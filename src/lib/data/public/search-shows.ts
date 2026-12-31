import type { PrismaClient } from "@/generated/prisma/client";
import { getTimelineCards } from "@/lib/data/cards/read";
import { workPlaysAndSummary } from "@/lib/data/counting";
import { getPrisma } from "@/lib/db";
import { isoDateText } from "@/lib/data/wording";
import type { SearchParams } from "@/lib/lists/query";
import type { RecordShows } from "@/components/ui/list/full-setlists";
import { bestMatch, type BestMatchKind } from "@/lib/search/best-match";
import type { FilterBar, FixedRecord } from "@/lib/shows/link-filters";
import type { RecordFilters } from "@/lib/shows/record-bars";
import type { FoundItem } from "@/lib/data/search";
import { flagsOfShowIds } from "./chosen-shows";
import { listedShowsOf, recordFilters } from "./record-shows";
import { loadPublicWorkRow } from "./work-queries";

/**
 * The search page's records with their totals, and the shows of the best match (HSA-678). The
 * totals come from the counting module: a place's, a band's or a person's listed shows, and a
 * song's counted plays (`WorkSummary`), so a fragment or a quote is listed but not counted.
 */

/** A found record with its totals, as a row of the results. */
export interface FoundRecord extends FoundItem {
  shows: number;
  first: string | null;
  last: string | null;
}

/** The best match's shows under the filter row. */
export interface BestShows {
  record: FixedRecord;
  label: string;
  kind: BestMatchKind;
  shows: RecordShows;
  filters: RecordFilters | null;
}

const RECORD_OF: Record<BestMatchKind, FixedRecord["kind"]> = { place: "Place", band: "Band", person: "Person", work: "Work" };

const isMatchKind = (kind: string): kind is BestMatchKind => kind in RECORD_OF;

/** The fixed record of a found item; null for an event or a record with no page. */
function fixedOf(item: FoundItem): FixedRecord | null {
  if (item.slug === null) return null;
  switch (item.kind) {
    case "place":
    case "band":
    case "person":
    case "work":
      return { kind: RECORD_OF[item.kind], slug: item.slug };
    default:
      return null;
  }
}

/** The date of each show, in the quotable form. */
async function datesOf(db: PrismaClient, ids: readonly number[]): Promise<Map<number, string | null>> {
  if (ids.length === 0) return new Map();
  const rows = await db.show.findMany({ where: { id: { in: [...ids] } }, select: { id: true, dateYear: true, dateMonth: true, dateDay: true } });
  return new Map(rows.map((row) => [row.id, isoDateText(row)]));
}

/** The shows a record counts, and its first and last show. */
async function totalsOf(record: FixedRecord, db: PrismaClient): Promise<{ shows: number; firstId: number | null; lastId: number | null }> {
  if (record.kind === "Work") {
    const work = await loadPublicWorkRow(db, record.slug);
    if (!work) return { shows: 0, firstId: null, lastId: null };
    const { summary } = await workPlaysAndSummary(db, work.id);
    return { shows: summary.timesPlayed, firstId: summary.first, lastId: summary.last };
  }
  const rows = await listedShowsOf(record, db);
  return { shows: rows.length, firstId: rows[0]?.showId ?? null, lastId: rows.at(-1)?.showId ?? null };
}

/** Each found record with its totals, in the order found. An event or a record with no page has no totals. */
export async function foundRecords(items: readonly FoundItem[], db: PrismaClient = getPrisma()): Promise<FoundRecord[]> {
  const totals = await Promise.all(items.map((item) => {
    const record = fixedOf(item);
    return record ? totalsOf(record, db) : Promise.resolve({ shows: 0, firstId: null, lastId: null });
  }));
  const dates = await datesOf(db, totals.flatMap((one) => [one.firstId, one.lastId].filter((id): id is number => id !== null)));
  return items.map((item, i) => {
    const one = totals[i] ?? { shows: 0, firstId: null, lastId: null };
    return { ...item, shows: one.shows, first: one.firstId === null ? null : (dates.get(one.firstId) ?? null), last: one.lastId === null ? null : (dates.get(one.lastId) ?? null) };
  });
}

/** The filter row of the search page: the best match is fixed, and every address keeps the search text. */
export function searchBar(record: FixedRecord, text: string): FilterBar {
  return { path: "/search", view: null, record, filters: record.kind === "Work" ? ["dates", "who", "place", "kinds", "setlist", "rec"] : ["dates", "who", "place", "song", "kinds", "setlist", "rec"], keep: [["q", text]] };
}

/** The best match among the found records, with its shows and the filter row; null when no record found has a show. */
export async function bestShows(records: readonly FoundRecord[], text: string, params: SearchParams, db: PrismaClient = getPrisma()): Promise<BestShows | null> {
  const candidates = records.flatMap((one) => {
    const record = fixedOf(one);
    return record && isMatchKind(one.kind) ? [{ ...one, kind: one.kind, record }] : [];
  });
  const best = bestMatch(candidates);
  if (!best) return null;
  const ids = (await listedShowsOf(best.record, db)).map((row) => row.showId);
  const [rows, facts, filters] = await Promise.all([getTimelineCards(ids, db), flagsOfShowIds(ids, db), recordFilters(searchBar(best.record, text), params, db)]);
  return { record: best.record, label: best.label, kind: best.kind, shows: { rows, ...facts }, filters };
}
