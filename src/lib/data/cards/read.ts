import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { showBandTheme } from "@/lib/band-theme";
import { cardMarkOf, cardMarkedIds, hunterSatOutIds, type CountingMark } from "@/lib/data/counting";
import { showLabelsFor } from "@/lib/data/labels/place-chain";
import type { PublicTimelineCard } from "@/lib/data/public/card-types";
import { buildShowSets, byKey, inOrder, lineupBandIds, lineupByShow } from "@/lib/data/public/show-sets";
import type { PublicCertainty } from "@/lib/data/public/show-types";
import { groupNotes } from "@/lib/data/setlist";
import { cardStatusWords, publicCertaintyWords, showTypeNote } from "@/lib/data/wording";
import { buildShowSetlist, hasSetlist } from "@/lib/shows/setlist";
import { cardLineupSql, cardNotesSql, cardQuotesSql, cardSegmentsSql, cardSetsSql, cardShowsSql, cardVocalsSql, cardWorksSql, type CardSegmentSql, type CardSetSql, type CardShowSql } from "./queries";
import { labelFactsOf, lineupRowOf, noteRowOf, quotesOf, segmentRowsOf, segmentWorksOf, setRowOf, setsShowOf, structureRowOf } from "./rows";

const unique = (list: readonly number[]) => [...new Set(list)];

/**
 * The counting marks of the marked segments (`cardMarkedIds`), worded by the counting module
 * (`cardMarkOf`) from each segment's extent and its set's and show's types.
 */
function marksOf(marked: readonly number[], segments: readonly CardSegmentSql[], sets: readonly CardSetSql[], shows: readonly CardShowSql[]): Map<number, CountingMark> {
  const showCounts = new Map(shows.map((show) => [show.id, show.typeCounts]));
  const places = new Map(sets.map((set) => [set.id, { setCounts: set.typeCounts, showCounts: showCounts.get(set.showId) ?? true }]));
  const rows = new Map(segments.map((row) => [row.id, row]));
  const out = new Map<number, CountingMark>();
  for (const id of marked) {
    const row = rows.get(id);
    const place = row ? places.get(row.setId) : undefined;
    if (row?.extent && place) out.set(id, cardMarkOf(row.extent, place));
  }
  return out;
}

/** The first round: everything that the show IDs alone find. */
function readShows(db: PrismaClient, ids: number[]) {
  return Promise.all([cardShowsSql(db, ids), cardSetsSql(db, ids), cardSegmentsSql(db, ids), cardMarkedIds(db, ids), hunterSatOutIds(db, ids)]);
}

/** The second round: what hangs on the public segments, their works and the bands, by ID. */
function readParts(db: PrismaClient, shows: CardShowSql[], sets: CardSetSql[], segments: CardSegmentSql[]) {
  const shown = segments.filter((row) => row.shown);
  const segmentIds = shown.map((row) => row.id);
  const workIds = shown.flatMap((row) => [row.workId, row.tuneId].filter((id): id is number => id !== null));
  const setsOf = byKey(sets.map(setRowOf), (set) => set.showId);
  const bandIds = unique(shows.flatMap((show) => lineupBandIds(setsShowOf(show), setsOf.get(show.id) ?? [])));
  return Promise.all([
    showLabelsFor(db, shows.map(labelFactsOf)),
    cardWorksSql(db, unique(workIds)),
    cardVocalsSql(db, segmentIds),
    cardLineupSql(db, { bandIds, showIds: shows.map((show) => show.id), setIds: sets.map((set) => set.id), segmentIds }),
    cardNotesSql(db, segmentIds),
    cardQuotesSql(db, segmentIds),
  ]);
}

/**
 * The timeline cards of these shows, in the order given (HSA-601): what `TimelineCard` draws and
 * nothing more. Plain SQL in two rounds, a fixed number of queries whatever the number of shows:
 * the shows, the sets, the segments, the counting marks and the sets and segments Hunter sat out;
 * then the segments' works, each once with its default singers, the vocal entries, the lineup,
 * the notes and the quotes, by ID, and
 * the place tree. The rows go through the show page's own builders (`buildShowSets`,
 * `buildShowSetlist`), so a card's lines are the Complete view's. A show that is not public drops out.
 */
export async function getTimelineCards(ids: number[], db: PrismaClient = getPrisma()): Promise<PublicTimelineCard[]> {
  if (ids.length === 0) return [];
  const [shows, sets, segments, marked, satOut] = await readShows(db, ids);
  const [labels, works, vocals, lineupSql, noteSql, quoteSql] = await readParts(db, shows, sets, segments);
  const setRows = sets.map(setRowOf);
  const showOfSet = new Map(sets.map((set) => [set.id, set.showId]));
  const details = segmentRowsOf(segments, segmentWorksOf(works), vocals);
  const showOfSegment = new Map(details.map((row) => [row.id, showOfSet.get(row.setId)!]));
  const lineupOf = lineupByShow(lineupSql.map(lineupRowOf), showOfSet, showOfSegment);
  const setsOf = byKey(setRows, (set) => set.showId);
  const structureOf = byKey(segments.map(structureRowOf), (row) => showOfSet.get(row.setId) ?? null);
  const segmentsOf = byKey(details, (row) => showOfSet.get(row.setId) ?? null);
  const parts = { details: new Map(details.map((row) => [row.id, row])), notes: groupNotes(noteSql.map(noteRowOf)), counted: marksOf(marked, segments, sets, shows), satOut };
  const quotes = quotesOf(quoteSql);
  return inOrder(ids, shows, labels).map(({ row, label }): PublicTimelineCard => {
    const id = row.id;
    const show = setsShowOf(row);
    const own = setsOf.get(id) ?? [];
    const rows = { ...parts, sets: own, structure: structureOf.get(id) ?? [], segments: segmentsOf.get(id) ?? [], lineupRows: lineupOf(id, lineupBandIds(show, own)) };
    const { sets: built } = buildShowSets(show, rows, { showLines: false });
    const theme = showBandTheme(show.band);
    return {
      id,
      slug: row.slug,
      date: label.date,
      timeText: label.timeText,
      placeName: label.placeName,
      placeLine: label.placeLine,
      placeCertainty: row.placeCertainty as PublicCertainty,
      band: theme && show.band ? { name: show.band.name, ...theme } : null,
      kind: showTypeNote(row.showType),
      statusWords: cardStatusWords(row.status as Parameters<typeof cardStatusWords>[0], row.statusCertainty as PublicCertainty),
      statusDoubt: publicCertaintyWords(row.statusCertainty as PublicCertainty),
      hasRecording: row.hasRecording,
      listed: hasSetlist(built),
      // The Complete view's own setlist and numbered notes (HSA-585). Stage talk is not on a card.
      lines: buildShowSetlist(built, new Map(), quotes, { stageTalk: false }),
    };
  });
}
