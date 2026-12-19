import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { cardStatusWords, publicCertaintyWords, showTypeNote, timeText } from "@/lib/data/wording";
import { showBandTheme } from "@/lib/band-theme";
import { isShown } from "@/lib/data/visibility";
import { showLabelsFor } from "@/lib/data/labels/place-chain";
import { showLabelOf } from "@/lib/data/labels";
import { compactSetlist } from "@/lib/data/setlist";
import { countSongs } from "@/lib/data/setlist/numbers";
import { showBillFrom } from "@/lib/data/bills";
import { noteLead } from "@/lib/data/text";
import { buildShowSetlist, hasSetlist } from "@/lib/shows/setlist";
import type { PublicShowCard, PublicShowLine } from "./card-types";
import { cardSets } from "./card-sets";
import { loadCardShows, type CardShowRow } from "./show-card-queries";
import type { PublicSet } from "./show-types";

// The show cards: the one read behind every list of shows as cards (the year list, the homepage,
// the shows that weren't) and the place and band pages' shows.

/** The first and last of a record's shows, in show order: the shows its facts name. */
export function endShowIds(order: readonly { showId: number }[]): number[] {
  return [order[0], order.at(-1)].flatMap((row) => (row ? [row.showId] : []));
}

/** From this many shows a list of cards takes the batched read: faster for hundreds, two queries more for a few. */
const BATCHED_FROM = 100;

/**
 * Every show of a list with no pages (HSA-557), in the order given, as cards: a band's shows, a
 * filtered show list. A long list takes the batched read, as the full shows index does.
 */
export function allCards(ids: number[], db: PrismaClient): Promise<PublicShowCard[]> {
  return getShowCards(ids, db, { batched: ids.length >= BATCHED_FROM });
}

/** Each reason once, in set order. */
function incompleteReasonsOf(sets: readonly PublicSet[]): string[] {
  return [...new Set(sets.flatMap((set) => (set.incompleteReason ? [set.incompleteReason] : [])))];
}

/**
 * The show cards of these shows, in the order given. A fixed number of queries, whatever the
 * number of shows: one for the shows with their bill, first note and a recording, then the sets
 * (`cardSets`: the show page's sets, segments, notes, lineup and quotes), plus the place tree. A
 * show that is not public drops out. With `options.batched`, the segment details take four plain
 * queries instead of one with a sub-query per relation: it is faster for hundreds of shows (the
 * full shows index, HSA-440) and costs two more queries for a page of a few.
 */
export async function getShowCards(ids: number[], db: PrismaClient = getPrisma(), options: { batched?: boolean } = {}): Promise<PublicShowCard[]> {
  if (ids.length === 0) return [];
  const rows = loadCardShows(db, ids);
  const dated = rows.then((found) => found.map((row) => ({ ...row, date: showLabelOf(row).date })));
  const [lines, { sets, notCounted, quotes }] = await Promise.all([rows.then((found) => showLines(ids, found, db)), cardSets(db, ids, dated, options.batched ?? false)]);
  return lines.map(({ row, line }): PublicShowCard => {
    const showSets = sets.get(row.id) ?? [];
    const note = row.entity.notes[0]?.note.body;
    return {
      ...line,
      billedAs: row.billedAs,
      statusWords: cardStatusWords(row.status, row.statusCertainty),
      statusDoubt: publicCertaintyWords(row.statusCertainty),
      setlist: compactSetlist(showSets),
      // The Complete view's own setlist and numbered notes (HSA-585). Stage talk is not on a card.
      lines: buildShowSetlist(showSets, new Map(), quotes),
      listed: hasSetlist(showSets),
      hasRecording: row.recordings.length > 0,
      counted: !notCounted.has(row.id),
      count: notCounted.has(row.id) ? countSongs([]) : countSongs(showSets),
      noteLead: note ? noteLead(note) : null,
      incompleteReasons: incompleteReasonsOf(showSets),
      bill: showBillFrom(row.bill, row.bandId),
    };
  });
}

/** The shows' lines, in the order given: one read, the place tree. A show that is not public drops out. */
async function showLines(ids: number[], rows: CardShowRow[], db: PrismaClient) {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const labels = await showLabelsFor(db, rows);
  return ids.flatMap((id) => {
    const row = byId.get(id);
    const label = labels.get(id);
    if (!row || !label) return [];
    const theme = showBandTheme(row.band);
    const line: PublicShowLine = {
      id: row.id,
      slug: row.slug,
      date: label.date,
      timeText: timeText(row),
      placeName: label.placeName,
      placeLine: label.placeLine,
      placeSlug: isShown(row.place) ? row.place.slug : null,
      placeCertainty: row.placeCertainty,
      band: theme && row.band ? { name: row.band.name, ...theme } : null,
      kind: row.showType ? showTypeNote(row.showType.name) : null,
      statusWords: cardStatusWords(row.status, row.statusCertainty),
    };
    return [{ row, line }];
  });
}

/**
 * Every show of a record's table (a place's shows, HSA-557), in the order given, as lines: the
 * date, place, band and type, with no setlist. A fixed number of queries, whatever the number of shows.
 */
export async function getShowLines(order: readonly { showId: number }[], db: PrismaClient): Promise<PublicShowLine[]> {
  if (order.length === 0) return [];
  const ids = order.map((one) => one.showId);
  return (await showLines(ids, await loadCardShows(db, ids), db)).map(({ line }) => line);
}
