import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { cardStatusWords, publicCertaintyWords,showTypeNote, timeText } from "@/lib/data/wording";
import { cardMarks, hunterSatOutIds } from "@/lib/data/counting";
import { showBandTheme } from "@/lib/band-theme";
import { isShown, publicName } from "@/lib/data/visibility";
import { showLabelsFor } from "@/lib/data/labels/place-chain";
import { setLabelOf } from "@/lib/data/labels";
import { compactSetlist, flatRows, structureBySet } from "@/lib/data/setlist";
import { countSongs } from "@/lib/data/setlist/numbers";
import { showBillFrom } from "@/lib/data/bills";
import { noteLead } from "@/lib/data/text";
import type { PublicShowCard, PublicShowLine } from "./card-types";
import { loadCardSets, loadCardShows, type CardSetRow } from "./show-card-queries";
import { loadPublicSegments, loadPublicSegmentsBatched, loadSegmentStructure } from "./show-queries";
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

/** The public sets of each show, with their segments built by the show page's rules. */
async function setsByShow(db: PrismaClient, showIds: number[], batched: boolean): Promise<{ sets: Map<number, PublicSet[]>; notCounted: Set<number> }> {
  // A card's line lists the songs of a show that does not count too, marked as if it counted; its count stays empty (item 189).
  const [sets, { marks: counted, notCounted }, satOut] = await Promise.all([loadCardSets(db, showIds), cardMarks(db, showIds), hunterSatOutIds(db, showIds)]);
  const structure = await loadSegmentStructure(db, sets.map((set) => set.id));
  const setIds = sets.map((set) => set.id);
  const details = await (batched ? loadPublicSegmentsBatched(db, setIds) : loadPublicSegments(db, setIds));
  const detailById = new Map(details.map((row) => [row.id, row]));
  const structureOf = structureBySet(structure);
  const out = new Map<number, PublicSet[]>();
  const built = (set: CardSetRow): PublicSet => {
    return {
      id: set.id,
      label: setLabelOf(set.setType),
      band: publicName(set.band),
      lineup: [],
      hunterSatOut: satOut.sets.has(set.id),
      notes: [],
      incompleteReason: set.incompleteReason?.name ?? null,
      segments: flatRows(structureOf.get(set.id) ?? [], { details: detailById, notes: new Map(), lineup: new Map(), singers: new Map(), counted, satOut: satOut.segments }),
    };
  };
  for (const set of sets) out.set(set.showId, [...(out.get(set.showId) ?? []), built(set)]);
  return { sets: out, notCounted };
}

/** Each reason once, in set order. */
function incompleteReasonsOf(sets: readonly PublicSet[]): string[] {
  return [...new Set(sets.flatMap((set) => (set.incompleteReason ? [set.incompleteReason] : [])))];
}

/**
 * The show cards of these shows, in the order given. A fixed number of queries, whatever the
 * number of shows: one for the shows with their bill and first note, one for the sets, two for
 * the segments, plus the counting marks, the sets and segments Hunter sat out, and the place tree.
 * A show that is not public drops out. With `options.batched`, the segment details take four
 * plain queries instead of one with a sub-query per relation: it is faster for hundreds of shows
 * (the full shows index, HSA-440) and costs two more queries for a page of a few.
 */
export async function getShowCards(ids: number[], db: PrismaClient = getPrisma(), options: { batched?: boolean } = {}): Promise<PublicShowCard[]> {
  if (ids.length === 0) return [];
  const [lines, { sets, notCounted }] = await Promise.all([showLines(ids, db), setsByShow(db, ids, options.batched ?? false)]);
  return lines.map(({ row, line }): PublicShowCard => {
    const showSets = (sets.get(row.id) ?? []).map((set) => ({ ...set, band: set.band && set.band !== line.band?.name ? set.band : null }));
    const note = row.entity.notes[0]?.note.body;
    return {
      ...line,
      billedAs: row.billedAs,
      statusWords: cardStatusWords(row.status, row.statusCertainty),
      statusDoubt: publicCertaintyWords(row.statusCertainty),
      setlist: compactSetlist(showSets),
      counted: !notCounted.has(row.id),
      count: notCounted.has(row.id) ? countSongs([]) : countSongs(showSets),
      noteLead: note ? noteLead(note) : null,
      incompleteReasons: incompleteReasonsOf(showSets),
      bill: showBillFrom(row.bill, row.bandId),
    };
  });
}

/** The shows' rows and their lines, in the order given: two reads, the shows and the place tree. A show that is not public drops out. */
async function showLines(ids: number[], db: PrismaClient) {
  const rows = await loadCardShows(db, ids);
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
  return (await showLines(order.map((one) => one.showId), db)).map(({ line }) => line);
}
