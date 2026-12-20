import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { foldName } from "@/lib/fold-name";
import { publicHref } from "@/lib/record-links";
import { parsePeriod, type Period } from "@/lib/shows/period";
import { PLAIN_SHOW_LIST, parseMonthDay } from "@/lib/shows/show-list";
import { BAND_GROUPS, BAND_GROUP_LABELS, type BandGroup } from "@/lib/band-group";
import type { ShowListQuery } from "@/lib/validation/show-list";
import { countByGroup, countByYear, filterShows, flagsOfShows, showYears, type ShowListFilter } from "@/lib/data/shows/public-list";
import { serverQueryOf, type ShowFlags } from "@/lib/shows/show-filters";
import { showIndex } from "@/lib/data/order";
import { findPlaces, findWho, findWorks, publicBands, type NameMatchRow } from "@/lib/data/shows/public-list-find";
import { getTimelineCards } from "@/lib/data/cards";
import { getShowLines } from "./cards";
import { bandThemeClass } from "@/lib/band-theme";
import { cardKindWords, dateDoubt, listDateText, placeLineText } from "@/lib/data/wording";
import type { PublicShowIndex, PublicShowList, ShowListMatch, BandChip, BrowserShowList, EveryShowCard, PeriodShowList, ShowRow } from "./show-list-types";
import type { PublicShowLine } from "./card-types";

const match = (kind: ShowListMatch["kind"], type: string) => (row: NameMatchRow): ShowListMatch => ({
  kind,
  name: row.name,
  href: publicHref(type, row.slug),
});

interface Resolved {
  filter: ShowListFilter;
  matches: ShowListMatch[];
  unmatched: PublicShowList["unmatched"];
}

/** Turn the query into IDs and parts: the text filters find their records first. */
async function resolve(query: ShowListQuery, db: PrismaClient): Promise<Resolved> {
  const period = query.date ? parsePeriod(query.date) : null;
  const on = query.on ? parseMonthDay(query.on) : null;
  const text = { song: foldName(query.song), place: foldName(query.place), who: foldName(query.who) };
  const [works, places, who] = await Promise.all([
    text.song ? findWorks(db, text.song) : null,
    text.place ? findPlaces(db, text.place) : null,
    text.who ? findWho(db, text.who) : null,
  ]);
  const people = who?.people ?? null;
  const matchedBands = who?.bands ?? null;
  const unmatched: PublicShowList["unmatched"] = [];
  if (works?.length === 0) unmatched.push("song");
  if (places?.length === 0) unmatched.push("place");
  if (matchedBands?.length === 0 && people?.length === 0) unmatched.push("who");
  return {
    filter: {
      all: query.all,
      // A date the list cannot read matches no show, rather than every show.
      date: period ? { from: period.from, to: period.to } : query.date ? "never" : null,
      onDay: on,
      placeIds: places ? places.map((row) => row.id) : null,
      workIds: works ? works.map((row) => row.id) : null,
      who: matchedBands && people ? { bandIds: matchedBands.map((row) => row.id), personIds: people.map((row) => row.id) } : null,
      bands: query.band.length > 0 ? query.band : null,
      kinds: query.kind,
      withRecording: query.rec,
      withSetlist: query.setlist,
    },
    matches: [
      ...(works ?? []).map(match("song", "Work")),
      ...(places ?? []).map(match("place", "Place")),
      ...(matchedBands ?? []).map(match("band", "Band")),
      ...(people ?? []).map(match("person", "Person")),
    ],
    unmatched,
  };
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
  const { filter, matches, unmatched } = await resolve(query, db);
  const { shows, beforeBands, years, span, bands } = await filterShows(db, filter);
  const chipList = bandChips(countByGroup(beforeBands, bands), query.band);
  return {
    total: shows.length,
    cards: await getTimelineCards(shows.slice(0, options.cards ?? shows.length).map((row) => row.id), db),
    years,
    span,
    chips: chipList,
    allBands: beforeBands.length,
    matches,
    unmatched,
  };
}

/**
 * A year, month or day page (HSA-594): the period's shows as timeline cards, in the show order, with
 * the facts the pill row compares (`flagsOfShows`). The Years panel counts every listed show, so
 * their facts come too (`every`), with every year that has shows, for the year pill's ‹ ›.
 */
export async function listPeriodShows(period: Period, db: PrismaClient = getPrisma()): Promise<PeriodShowList> {
  const { shows, listed, years, span, bands } = await filterShows(db, { all: false, date: { from: period.from, to: period.to }, onDay: null, placeIds: null, workIds: null, who: null, bands: null });
  const [every, cards] = await Promise.all([flagsOfShows(db, listed, bands), getTimelineCards(shows.map((row) => row.id), db)]);
  const inPeriod = new Set(shows.map((row) => row.id));
  return { cards, flags: every.filter((one) => inPeriod.has(one.id)), every, span, years: years.map((one) => one.year) };
}

/** A show's slim row (HSA-592), from its line. The tapes page's rows too (HSA-626). */
export function showRowOf(line: PublicShowLine): ShowRow {
  return {
    id: line.id,
    href: publicHref("Show", line.slug),
    date: listDateText(line.date),
    time: line.timeText,
    place: placeLineText(line.placeLine, line.placeCertainty),
    kind: line.kind ? cardKindWords(line.kind) : null,
    status: line.statusWords,
    dateDoubt: dateDoubt(line.date),
    band: line.band?.name ?? null,
    theme: bandThemeClass(line.band),
  };
}

/**
 * The shows page's list (HSA-591, HSA-592): every show the address's server filters allow (a
 * song, a band or person, a place, a day of the year, a date that is not a range of years, the
 * shows that weren't), each as a slim row, with the facts the browser filters compare
 * (`flagsOfShows`). The page's form then filters in the browser (`src/lib/shows/show-filters.ts`).
 * No setlist loads: a show's setlist is on its page and on its year's page.
 */
export async function listShowsForBrowser(query: ShowListQuery, db: PrismaClient = getPrisma()): Promise<BrowserShowList> {
  const { filter, matches, unmatched } = await resolve(serverQueryOf(query), db);
  const { shows, span, bands } = await filterShows(db, filter);
  const [flags, lines] = await Promise.all([flagsOfShows(db, shows, bands), getShowLines(shows.map((row) => ({ showId: row.id })), db)]);
  return { rows: lines.map(showRowOf), flags, span, matches, unmatched };
}

/**
 * The facts of every public show, for the home page's pill row (HSA-595): the flags and year span
 * the shows page filters by, with no rows and no cards.
 */
export async function listShowFlags(db: PrismaClient = getPrisma()): Promise<{ flags: ShowFlags[]; span: { first: number; last: number } | null }> {
  const { shows, span, bands } = await listedShows(db);
  return { flags: await flagsOfShows(db, shows, bands), span };
}

/** Every listed show (item 189), with no server filter: the shows of the plain `/shows`. */
async function listedShows(db: PrismaClient) {
  const { filter } = await resolve(serverQueryOf(PLAIN_SHOW_LIST), db);
  return filterShows(db, filter);
}

/**
 * The plain public server's shows page (HSA-608): every listed show as a timeline card, in the
 * show order, with the facts the pill row compares. The cards come in one pass
 * (`getTimelineCards`), a fixed number of queries for any number of shows.
 */
export async function listEveryShowCard(db: PrismaClient = getPrisma()): Promise<EveryShowCard> {
  const { shows, span, bands } = await listedShows(db);
  const [flags, cards] = await Promise.all([flagsOfShows(db, shows, bands), getTimelineCards(shows.map((row) => row.id), db)]);
  return { cards, flags, span };
}

/**
 * The slim rows and browser facts of shows a page chose itself, such as the search results
 * (HSA-597). Every visible show of the IDs lists, whether it counts or not, in the order of the
 * IDs. The pill row then filters them in the browser.
 */
export async function browserListOfShows(ids: readonly number[], db: PrismaClient = getPrisma()): Promise<{ rows: ShowRow[]; flags: ShowFlags[]; span: { first: number; last: number } | null }> {
  if (ids.length === 0) return { rows: [], flags: [], span: null };
  const wanted = new Set(ids);
  const [index, bandList] = await Promise.all([showIndex(db), publicBands(db)]);
  const found = new Map(index.shows.filter((show) => wanted.has(show.id)).map((show) => [show.id, show]));
  const shows = ids.flatMap((id) => found.get(id) ?? []);
  const [flags, lines] = await Promise.all([flagsOfShows(db, shows, new Map(bandList.map((band) => [band.id, band]))), getShowLines(shows.map((show) => ({ showId: show.id })), db)]);
  const years = flags.flatMap((one) => (one.year === null ? [] : [one.year]));
  return { rows: lines.map(showRowOf), flags, span: years.length > 0 ? { first: Math.min(...years), last: Math.max(...years) } : null };
}
