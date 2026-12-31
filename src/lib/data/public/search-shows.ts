import type { PrismaClient } from "@/generated/prisma/client";
import { getTimelineCards } from "@/lib/data/cards";
import { find, type Found, type ShowResult } from "@/lib/data/search";
import { performancesCountNote } from "@/lib/data/wording";
import { getPrisma } from "@/lib/db";
import type { SearchParams } from "@/lib/lists/query";
import type { BestMatchKind } from "@/lib/search/best-match";
import type { FixedRecord } from "@/lib/shows/link-filters";
import { searchBar, type RecordFilters } from "@/lib/shows/record-bars";
import { yearInstead } from "@/lib/shows/date-picker";
import { parsePeriod, periodPath, yearPeriod, type Period } from "@/lib/shows/period";
import { listFacts, NO_BROWSER_FILTER, shownIds, yearsWithShows, type ShowFlags } from "@/lib/shows/show-filters";
import type { PublicTimelineCard } from "./card-types";
import { flagsOfShowIds } from "./chosen-shows";
import { listedShowsOf, recordFilters } from "./record-shows";
import { foundRecords, type FoundRecord, type FoundTableGroup } from "./search-records";
import { listedShowFlags } from "./show-list";
import { getPublicWorkRows } from "./work-performances";

/**
 * The shows of the search results page (HSA-678), as the show list's cards: those of the best
 * match, of each event found, and of a typed date. The totals come from the shared modules.
 */

/** The best match's shows under the filter row. */
export interface BestShows {
  record: FixedRecord;
  /** The record's name in the heading; a place that shares its name says where it is. */
  label: string;
  kind: BestMatchKind;
  isVenue: boolean;
  /** The record's total, as its row says it. */
  total: number;
  shows: { rows: PublicTimelineCard[]; flags: ShowFlags[]; span: { first: number; last: number } | null };
  /** The filter row; null for a record with a few shows, as on its own page. */
  filters: RecordFilters | null;
  /** A song's line when some of its shows do not count ("157 performances, 1 more as a fragment"). */
  countNote: string | null;
}

const RECORD_OF: Record<BestMatchKind, FixedRecord["kind"]> = { place: "Place", band: "Band", person: "Person", work: "Work" };

/** The shows of the best match, with its filter row; null with no best match. */
export async function bestShows(best: FoundRecord | null, text: string, params: SearchParams, db: PrismaClient = getPrisma()): Promise<BestShows | null> {
  if (!best || best.slug === null) return null;
  const record: FixedRecord = { kind: RECORD_OF[best.kind], slug: best.slug };
  // A song's rows give its shows and its count note; a person's shows came with the count.
  const plays = best.kind === "work" ? await getPublicWorkRows(best.id, db) : null;
  const ids = plays?.rows.map((row) => row.showId) ?? best.showIds ?? (await listedShowsOf(record, db)).map((row) => row.showId);
  const bar = searchBar({ record, isVenue: best.isVenue, rows: ids.length }, text);
  const [rows, facts, filters] = await Promise.all([getTimelineCards(ids, db), flagsOfShowIds(ids, db), recordFilters(bar, params, db)]);
  return { record, label: best.fullName, kind: best.kind, isVenue: best.isVenue, total: best.shows, shows: { rows, ...facts }, filters, countNote: plays && performancesCountNote(plays) };
}

/** The cards of shows a search found, in their order. A show that does not count has its notice as its status (item 149). */
async function noticedCards(shows: readonly ShowResult[], db: PrismaClient): Promise<PublicTimelineCard[]> {
  const notices = new Map(shows.map((show) => [show.id, show.notice]));
  return (await getTimelineCards([...notices.keys()], db)).map((card) => ({ ...card, statusWords: notices.get(card.id) ?? card.statusWords }));
}

/** An event found, with its shows as cards. */
export interface EventShows {
  id: number;
  label: string;
  cards: PublicTimelineCard[];
}

/** The events found, each with its shows. The cards load once for all of them. */
export async function eventShows(events: Found["events"], db: PrismaClient = getPrisma()): Promise<EventShows[]> {
  const cards = new Map((await noticedCards(events.flatMap((event) => event.shows), db)).map((card) => [card.id, card]));
  return events.map((event) => ({ id: event.id, label: event.label, cards: event.shows.flatMap((show) => cards.get(show.id) ?? []) }));
}

/** The shows of a typed date. */
export interface DateShows {
  words: string;
  href: string;
  /** True for a full day ("on May 17, 1963"). */
  on: boolean;
  /** Every public show of the date, also the ones that do not count. */
  cards: PublicTimelineCard[];
  /** The shows that the date's own page lists and counts. */
  counted: ReadonlySet<number>;
  /** The number of shows, as the date's own page says it (`listFacts`). */
  total: number;
  /** The year to offer when the date has no show that counts (`yearInstead`). */
  year: { year: number; href: string } | null;
}

/**
 * The shows of a typed date: every public one, with the count of the date's own page. The count
 * and the page read the same facts (`listedShowFlags`) under the same filter.
 */
export async function dateShows(found: Pick<Found, "date" | "shows">, db: PrismaClient = getPrisma()): Promise<DateShows | null> {
  if (!found.date) return null;
  const dates: Period | null = parsePeriod(found.date.href.split("/").at(-1) ?? "");
  const [{ flags }, cards] = await Promise.all([listedShowFlags(db), noticedCards(found.shows, db)]);
  const filter = { ...NO_BROWSER_FILTER, dates };
  const { shows: total } = listFacts(flags, filter);
  const year = total === 0 ? yearInstead(filter, yearsWithShows(flags)) : null;
  return { ...found.date, cards, counted: shownIds(flags, filter), total, year: year === null ? null : { year, href: periodPath(yearPeriod(year)) } };
}

/** Everything the results page reads of one search. */
export interface SearchPage {
  found: Found;
  groups: FoundTableGroup[];
  best: BestShows | null;
  events: EventShows[];
  date: DateShows | null;
}

/** The results of a search: the records with their totals, the events, and the shows of the best match or of the date. The page and the speed check both call this. */
export async function readSearchPage(text: string, params: SearchParams, db: PrismaClient = getPrisma()): Promise<SearchPage> {
  const found = await find(text, db);
  const { groups, best } = await foundRecords(found, db);
  const [shows, events, date] = await Promise.all([bestShows(best, text, params, db), eventShows(found.events, db), dateShows(found, db)]);
  return { found, groups, best: shows, events, date };
}
