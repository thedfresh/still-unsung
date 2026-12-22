import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { showBandTheme } from "@/lib/band-theme";
import { cardHeardIds, cardMarkOf, hunterSatOutIds, type CountingMark } from "@/lib/data/counting";
import { showLabelsFor } from "@/lib/data/labels/place-chain";
import type { PublicTimelineCard } from "@/lib/data/public/card-types";
import type { CardSetRow } from "@/lib/data/public/show-card-queries";
import { buildShowSets, byKey, inOrder, lineupBandIds, lineupByShow } from "@/lib/data/public/show-sets";
import type { PublicCertainty } from "@/lib/data/public/show-types";
import { groupNotes } from "@/lib/data/setlist";
import { cardStatusWords, publicCertaintyWords, showTypeNote, tookPlace } from "@/lib/data/wording";
import { buildShowSetlist, hasSetlist } from "@/lib/shows/setlist";
import { cardLineupSql, cardNotesSql, cardQuotesSql, cardSegmentsSql, cardSetsSql, cardShowsSql, cardVocalsSql, cardWorksSql, type CardSegmentSql, type CardSetSql, type CardShowSql } from "./queries";
import { labelFactsOf, lineupRowOf, noteRowOf, quotesOf, segmentRowsOf, segmentWorksOf, setRowOf, setsShowOf, structureRowOf } from "./rows";

const unique = (list: readonly number[]) => [...new Set(list)];

/**
 * The counting marks of the heard segments (`cardHeardIds`), worded by the counting module
 * (`cardMarkOf`) from each segment's extent and its set's and show's types.
 */
function marksOf(heard: readonly number[], segments: readonly CardSegmentSql[], sets: readonly CardSetSql[], shows: readonly CardShowSql[]): Map<number, CountingMark> {
  const out = new Map<number, CountingMark>();
  if (heard.length === 0) return out;
  const wanted = new Set(heard);
  const showCounts = new Map(shows.map((show) => [show.id, show.typeCounts]));
  const places = new Map(sets.map((set) => [set.id, { setCounts: set.typeCounts, showCounts: showCounts.get(set.showId) ?? true }]));
  for (const row of segments) {
    if (!wanted.has(row.id)) continue;
    const place = places.get(row.setId);
    if (row.extent && place) out.set(row.id, cardMarkOf(row.extent, place));
  }
  return out;
}

/** The works and tunes the public segments name, each once. */
function workIdsOf(segments: readonly CardSegmentSql[]): number[] {
  const ids = new Set<number>();
  for (const row of segments) {
    if (row.workId !== null) ids.add(row.workId);
    if (row.tuneId !== null) ids.add(row.tuneId);
  }
  return [...ids];
}

/** The lineup of the shows, their sets and their bands. */
function readLineup(db: PrismaClient, shows: CardShowSql[], setRows: CardSetRow[]) {
  const setsOf = byKey(setRows, (set) => set.showId);
  const bandIds = unique(shows.flatMap((show) => lineupBandIds(setsShowOf(show), setsOf.get(show.id) ?? [])));
  return cardLineupSql(db, { bandIds, showIds: shows.map((show) => show.id), setIds: setRows.map((set) => set.id) });
}

/**
 * Every read of the cards, each as soon as what it needs is in (HSA-630). The show IDs alone find
 * the shows, the sets, the segments, the heard marks, the sets and segments Hunter sat out, and
 * the segments' vocal entries, notes and quotes (`publicSegment` in `queries.ts`). The place
 * labels wait for the shows, the lineup for the shows and the sets, the works for the segments.
 */
async function readAll(db: PrismaClient, ids: number[]) {
  const shows = cardShowsSql(db, ids);
  const sets = cardSetsSql(db, ids).then((rows) => ({ rows, setRows: rows.map(setRowOf) }));
  const segments = cardSegmentsSql(db, ids);
  return Promise.all([
    shows,
    sets,
    segments,
    cardHeardIds(db, ids),
    hunterSatOutIds(db, ids),
    cardVocalsSql(db, ids),
    cardNotesSql(db, ids),
    cardQuotesSql(db, ids),
    shows.then((rows) => showLabelsFor(db, rows.map(labelFactsOf))),
    segments.then((rows) => cardWorksSql(db, workIdsOf(rows))),
    Promise.all([shows, sets]).then(([showRows, { setRows }]) => readLineup(db, showRows, setRows)),
  ]);
}

/**
 * The timeline cards of these shows, in the order given (HSA-601): what `TimelineCard` draws and
 * nothing more. Plain SQL, a fixed number of queries whatever the number of shows (`readAll`):
 * the shows, the sets, the segments, the heard marks, the sets and segments Hunter sat out, the
 * segments' vocal entries, notes and quotes, the segments' works, each once with its default
 * singers, the lineup, and the place tree. The rows go through the show page's own builders
 * (`buildShowSets`, `buildShowSetlist`), so a card's lines are the Complete view's. A show that is
 * not public drops out.
 */
export async function getTimelineCards(ids: number[], db: PrismaClient = getPrisma()): Promise<PublicTimelineCard[]> {
  if (ids.length === 0) return [];
  return buildTimelineCards(ids, await readCardRows(ids, db));
}

/** The rows of the cards of these shows, as the queries give them (`readAll`). The measure of `/shows` times this read apart. */
export function readCardRows(ids: number[], db: PrismaClient = getPrisma()) {
  return readAll(db, ids);
}

export type CardRows = Awaited<ReturnType<typeof readAll>>;

/** The cards of these shows, in the order given, from their rows (`readCardRows`). Pure: no database. */
export function buildTimelineCards(ids: number[], cardRows: CardRows): PublicTimelineCard[] {
  const [shows, { rows: sets, setRows }, segments, marked, satOut, vocals, noteSql, quoteSql, labels, works, lineupSql] = cardRows;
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
      tookPlace: tookPlace(row.status),
      hasRecording: row.hasRecording,
      listed: hasSetlist(built),
      // The Complete view's own setlist and numbered notes (HSA-585). Stage talk is not on a card.
      lines: buildShowSetlist(built, new Map(), quotes, { stageTalk: false }),
    };
  });
}
