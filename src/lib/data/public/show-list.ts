import { cache } from "react";
import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { publicHref } from "@/lib/record-links";
import { parsePeriod } from "@/lib/shows/period";
import { PLAIN_SHOW_LIST, parseMonthDay } from "@/lib/shows/show-list";
import { BAND_GROUPS, BAND_GROUP_LABELS, type BandGroup } from "@/lib/band-group";
import { hasYearBoxes, parseShowListQuery, type ShowListQuery } from "@/lib/validation/show-list";
import type { SearchParams } from "@/lib/lists/query";
import { countByGroup, countByYear, filterShows, flagsOfShows, showYears, type ShowListFilter } from "@/lib/data/shows/public-list";
import { serverQueryOf, type ShowFlags } from "@/lib/shows/show-filters";
import { pickedRecords } from "@/lib/data/shows/public-list-picks";
import { hasLinkFilters, linkFiltersOf, NO_LINK_FILTERS, type LinkFilters } from "@/lib/shows/link-filters";
import { getTimelineCards } from "@/lib/data/cards";
import { getShowLines } from "./cards";
import { bandThemeClass } from "@/lib/band-theme";
import { placeLineHref } from "@/lib/data/labels/card";
import { cardKindWords, dateDoubt, dateMarkWords, listDateText, placeLineText, publicCertaintyWords } from "@/lib/data/wording";
import type { PublicShowIndex, PublicShowList, BandChip, ShowCardList, ShowRow } from "./show-list-types";
import type { PublicShowLine } from "./card-types";
import { indexedShows, spanOf } from "./chosen-shows";

/** The records an address names, once per request: the page's head and its body both read them. */
const picksOnce = cache((who: string, place: string, song: string, db: PrismaClient) => pickedRecords({ who, place, song }, db));

/** Turn the query into IDs and parts: the filters that name a record find it first (`pickedRecords`). The pickers' counts read it too (`showPickOptions`). */
export async function resolve(query: ShowListQuery, db: PrismaClient): Promise<{ filter: ShowListFilter; links: LinkFilters }> {
  const period = query.date ? parsePeriod(query.date) : null;
  const on = query.on ? parseMonthDay(query.on) : null;
  const { workIds, placeIds, who, picks } = await picksOnce(query.who, query.place, query.song, db);
  const unread = (query.date !== "" && !period) || (query.on !== "" && !on) || query.unread.length > 0;
  return {
    filter: {
      all: query.all,
      // A date, a day, a band or a kind the list cannot read matches no show, rather than every show.
      date: unread ? "never" : period ? { from: period.from, to: period.to } : null,
      onDay: on,
      placeIds,
      workIds,
      who,
      bands: query.band.length > 0 ? query.band : null,
      kinds: query.kind,
      withRecording: query.rec,
      withSetlist: query.setlist,
    },
    links: linkFiltersOf(query, picks),
  };
}

/**
 * The query of a show list address. The Years boxes of an old form's address (`from`, `to`) need the
 * first and last year of the list, so only then are the years read first.
 */
export async function readShowListQuery(params: SearchParams, db: PrismaClient = getPrisma()): Promise<ShowListQuery> {
  if (!hasYearBoxes(params)) return parseShowListQuery(params);
  const years = await listPublicShowYears(db);
  return parseShowListQuery(params, years.length > 0 ? { first: years[0], last: years[years.length - 1] } : undefined);
}

/** The names in an address's server filters (HSA-674), for the page's head: the body's own read gives the same ones. */
export async function showListLinks(query: ShowListQuery, db: PrismaClient = getPrisma()): Promise<LinkFilters> {
  return hasLinkFilters(query) ? linkFiltersOf(query, (await picksOnce(query.who, query.place, query.song, db)).picks) : NO_LINK_FILTERS;
}

/** Every year with a listed public show (item 189): each has a year page (D1), for the sitemap. */
export function listPublicShowYears(db: PrismaClient = getPrisma()): Promise<number[]> {
  return showYears(db);
}

/** The six band-group chips with the shows each lists, in the groups' order. */
function bandChips(counts: Map<BandGroup, number>, chosen: readonly BandGroup[]): BandChip[] {
  return BAND_GROUPS.map((group) => ({ value: group, label: BAND_GROUP_LABELS[group], count: counts.get(group) ?? 0, chosen: chosen.includes(group) }));
}

/**
 * The shows index: every listed show (item 189) as a card in date order, with no paging; each year with
 * its number of shows, for the jump links; and the six band-group chips with their counts. With a
 * group chosen, the cards, years and counts are for that group. A count is what the year's page
 * lists under the same choice. The chip counts add up to "All bands". The cards load only with
 * `options.cards`: the home page reads the years alone.
 */
export async function listPublicShowIndex(query: Pick<ShowListQuery, "band">, db: PrismaClient = getPrisma(), options: { cards?: boolean } = {}): Promise<PublicShowIndex> {
  const filter = { all: false, date: null, onDay: null, placeIds: null, workIds: null, who: null, bands: query.band.length > 0 ? query.band : null };
  const { shows, beforeBands, bands } = await filterShows(db, filter);
  const years = countByYear(shows);
  return {
    years,
    total: shows.length,
    datedTotal: years.reduce((sum, one) => sum + one.count, 0),
    cards: options.cards ? await getTimelineCards(shows.map((show) => show.id), db) : [],
    chips: bandChips(countByGroup(beforeBands, bands), query.band),
    allBands: beforeBands.length,
  };
}

/**
 * The show list (A2.1 to A2.6): the shows that pass every filter, in date order, every one as a
 * card with no pages (HSA-557), and the band chips with their counts. The filter runs in memory on the show index
 * (`src/lib/data/shows/public-list.ts`); a fixed number of queries, whatever the number of shows.
 * The cards are timeline cards (`getTimelineCards`). With `options.cards`, only that many load.
 */
export async function listPublicShows(query: ShowListQuery, db: PrismaClient = getPrisma(), options: { cards?: number } = {}): Promise<PublicShowList> {
  const { filter, links } = await resolve(query, db);
  const { shows, beforeBands, years, span, bands } = await filterShows(db, filter);
  const chipList = bandChips(countByGroup(beforeBands, bands), query.band);
  return {
    total: shows.length,
    cards: await getTimelineCards(shows.slice(0, options.cards ?? shows.length).map((row) => row.id), db),
    years,
    span,
    chips: chipList,
    allBands: beforeBands.length,
    links,
  };
}


/** A show's slim row (HSA-592), from its line. The tapes page's rows too (HSA-626). */
export function showRowOf(line: PublicShowLine): ShowRow {
  const venue = line.placeLine[0]?.name;
  const doubt = publicCertaintyWords(line.placeCertainty);
  return {
    id: line.id,
    href: publicHref("Show", line.slug),
    date: listDateText(line.date),
    time: line.timeText,
    place: placeLineText(line.placeLine),
    placeHref: placeLineHref(line.placeLine),
    ...(venue && doubt ? { placeDoubt: { venue, words: doubt } } : {}),
    kind: line.kind ? cardKindWords(line.kind) : null,
    status: line.statusWords,
    dateDoubt: dateMarkWords(dateDoubt(line.date), line),
    band: line.band?.name ?? null,
    theme: bandThemeClass(line.band),
  };
}

/** Every listed show (item 189), with no server filter: the shows of the plain `/shows`. */
async function listedShows(db: PrismaClient) {
  const { filter } = await resolve(serverQueryOf(PLAIN_SHOW_LIST), db);
  return filterShows(db, filter);
}

/**
 * The facts of every listed show and the ends of their years, with no card and no row (HSA-670):
 * what a list page's key facts count. The same shows as the plain `/shows`.
 */
export async function listedShowFlags(db: PrismaClient = getPrisma()): Promise<{ flags: ShowFlags[]; span: { first: number; last: number } | null }> {
  const { shows, span, bands } = await listedShows(db);
  return { flags: await flagsOfShows(db, shows, bands), span };
}

/**
 * The show list with no server filter (HSA-608): every listed show as a timeline card, in the show
 * order, with the facts the pill row compares. The cards come in one pass (`getTimelineCards`), a
 * fixed number of queries for any number of shows.
 */
export async function listEveryShowCard(db: PrismaClient = getPrisma()): Promise<ShowCardList> {
  const { shows, span, bands } = await listedShows(db);
  const [flags, cards] = await Promise.all([flagsOfShows(db, shows, bands), getTimelineCards(shows.map((row) => row.id), db)]);
  return { cards, flags, span, total: shows.length, links: NO_LINK_FILTERS };
}

/**
 * The show list of an address (HSA-674): the shows its server filters leave (a band or player, a
 * place, a song, the shows that weren't, a date the list cannot read), with their cards and facts.
 * Only those shows' cards load, so a song's page holds its own shows. The pill row filters them
 * in the browser by the address's other filters. With no server filter, every listed show.
 */
export async function listShowCards(query: ShowListQuery, db: PrismaClient = getPrisma()): Promise<ShowCardList> {
  if (!hasLinkFilters(query)) return listEveryShowCard(db);
  const { filter, links } = await resolve(serverQueryOf(query), db);
  const { shows, listed, span, bands } = await filterShows(db, filter);
  const [flags, cards] = await Promise.all([flagsOfShows(db, shows, bands, { onlyThese: true }), getTimelineCards(shows.map((row) => row.id), db)]);
  return { cards, flags, span, total: listed.length, links };
}

/**
 * The slim rows and browser facts of shows a page chose itself, such as the search results
 * (HSA-597). Every visible show of the IDs lists, whether it counts or not, in the order of the
 * IDs. The pill row then filters them in the browser.
 */
export async function browserListOfShows(ids: readonly number[], db: PrismaClient = getPrisma()): Promise<{ rows: ShowRow[]; flags: ShowFlags[]; span: { first: number; last: number } | null }> {
  if (ids.length === 0) return { rows: [], flags: [], span: null };
  const { shows, bands } = await indexedShows(ids, db);
  const [flags, lines] = await Promise.all([flagsOfShows(db, shows, bands), getShowLines(shows.map((show) => ({ showId: show.id })), db)]);
  return { rows: lines.map(showRowOf), flags, span: spanOf(flags) };
}
