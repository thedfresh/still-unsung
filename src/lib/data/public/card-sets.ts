import type { PrismaClient } from "@/generated/prisma/client";
import { cardMarks, hunterSatOutIds } from "@/lib/data/counting";
import { groupNotes } from "@/lib/data/setlist";
import type { PublicDateParts, PublicSet } from "./show-types";
import { segmentQuotes, type SegmentQuote } from "./show-details";
import { loadLineup, type LineupRow } from "./show-more-queries";
import { loadCardSets, type CardSetRow, type CardShowRow } from "./show-card-queries";
import { loadPublicNotes, loadPublicSegments, loadPublicSegmentsBatched, loadSegmentStructure, publicSegmentsOf, type PublicSegmentRow, type SegmentStructureRow } from "./show-queries";
import { buildShowSets, lineupBandIds } from "./show-sets";

/**
 * The sets of the show cards (HSA-585), built by the show page's own rules (`buildShowSets`), so a
 * card's setlist and its numbered notes are the Complete view's. A fixed number of queries, whatever
 * the number of shows: the sets, the counting marks, the sets and segments Hunter sat out, the
 * structure, the segments (one query, or four batched), the segments' notes, the lineup and the
 * quotes. Each query starts as soon as the IDs it needs are known, not in rounds (HSA-600): the
 * notes and the quotes wait only for the segment IDs (one small query), not for the segments'
 * full rows, so the slowest query, not the sum of the rounds, sets the time.
 */
export interface CardSets {
  sets: Map<number, PublicSet[]>;
  /** The shows whose type does not count (item 189). */
  notCounted: Set<number>;
  quotes: Map<number, SegmentQuote[]>;
}

/** Items into lists by a key. */
function byKey<T>(items: readonly T[], key: (item: T) => number | null): Map<number, T[]> {
  const out = new Map<number, T[]>();
  for (const item of items) {
    const at = key(item);
    if (at === null) continue;
    const list = out.get(at);
    if (list) list.push(item);
    else out.set(at, [item]);
  }
  return out;
}

/** The lineup rows of each show: its bands' members, and its own, its sets' and its segments' entries. */
function lineupByShow(rows: LineupRow[], showOfSet: Map<number, number>, showOfSegment: Map<number, number>) {
  const byBand = byKey(rows, (row) => row.bandId);
  const own = byKey(rows, (row) => row.showId ?? (row.setId !== null ? (showOfSet.get(row.setId) ?? null) : row.segmentId !== null ? (showOfSegment.get(row.segmentId) ?? null) : null));
  return (showId: number, bandIds: number[]): LineupRow[] => {
    const all = [...bandIds.flatMap((id) => byBand.get(id) ?? []), ...(own.get(showId) ?? [])];
    return [...new Map(all.map((row) => [row.id, row])).values()].sort((a, b) => a.id - b.id);
  };
}

/** The public sets of each show, with their segments as the show page builds them. */
export async function cardSets(
  db: PrismaClient,
  showIds: number[],
  rows: Promise<readonly (CardShowRow & { date: PublicDateParts })[]>,
  batched: boolean,
): Promise<CardSets> {
  const setsRead = loadCardSets(db, showIds);
  const setIdsRead = setsRead.then((sets) => sets.map((set) => set.id));
  // The IDs alone, in the segments' own order and by their own filter, so the notes and quotes need not wait for the full rows.
  const segmentIdsRead = setIdsRead.then(async (setIds) => (await db.segment.findMany({ ...publicSegmentsOf(setIds), select: { id: true } })).map((row) => row.id));
  const bandIdsRead = Promise.all([rows, setsRead]).then(([shows, sets]) => {
    const setsOf = byKey<CardSetRow>(sets, (set) => set.showId);
    return new Map(shows.map((show) => [show.id, lineupBandIds(show, setsOf.get(show.id) ?? [])]));
  });
  const [sets, { marks: counted, notCounted }, satOut, structure, details, shows, noteRows, lineupRows, quotes, bandIdsOf] = await Promise.all([
    setsRead,
    cardMarks(db, showIds),
    hunterSatOutIds(db, showIds),
    setIdsRead.then((setIds) => loadSegmentStructure(db, setIds)),
    setIdsRead.then((setIds) => (batched ? loadPublicSegmentsBatched(db, setIds) : loadPublicSegments(db, setIds))),
    rows,
    segmentIdsRead.then((segmentIds) => loadPublicNotes(db, segmentIds)),
    Promise.all([bandIdsRead, setIdsRead, segmentIdsRead]).then(([bandIdsOf, setIds, segmentIds]) =>
      loadLineup(db, { bandIds: [...new Set([...bandIdsOf.values()].flat())], showIds, setIds, segmentIds }),
    ),
    segmentIdsRead.then((segmentIds) => segmentQuotes(segmentIds, db)),
    bandIdsRead,
  ]);
  const setsOf = byKey<CardSetRow>(sets, (set) => set.showId);
  const showOfSet = new Map(sets.map((set) => [set.id, set.showId]));
  const showOfSegment = new Map(details.map((row) => [row.id, showOfSet.get(row.setId)!]));
  const lineupOf = lineupByShow(lineupRows, showOfSet, showOfSegment);
  const structureOf = byKey<SegmentStructureRow>(structure, (row) => showOfSet.get(row.setId) ?? null);
  const segmentsOf = byKey<PublicSegmentRow>(details, (row) => showOfSet.get(row.setId) ?? null);
  const detailById = new Map(details.map((row) => [row.id, row]));
  const notes = groupNotes(noteRows);
  const out = new Map<number, PublicSet[]>();
  for (const show of shows) {
    const built = buildShowSets(show, {
      sets: setsOf.get(show.id) ?? [],
      structure: structureOf.get(show.id) ?? [],
      segments: segmentsOf.get(show.id) ?? [],
      details: detailById,
      notes,
      lineupRows: lineupOf(show.id, bandIdsOf.get(show.id) ?? []),
      counted,
      satOut,
    });
    out.set(show.id, built.sets);
  }
  return { sets: out, notCounted, quotes };
}
