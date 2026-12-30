/**
 * The shows list's browser filters (HSA-591, HSA-593): the pills of the pill row (Dates, Band,
 * Kind of show, Has a recording, Has a setlist). The server works out a few facts about each show
 * once (`ShowFlags`, by the rules of `src/lib/data/shows/public-list.ts`); the page then hides and
 * shows rows by comparing those facts, with no request to the server. The date span is any period
 * the address names: a year, a month, a day or a range (HSA-631); the day of any year is one too
 * (HSA-672). The filters a link sets (a song, a band or person, a place, the shows that weren't)
 * stay on the server: they choose which shows load. Pure: no database, no React.
 */
import { BAND_GROUPS, BAND_GROUP_LABELS, type BandGroup } from "@/lib/band-group";
import type { ShowListQuery } from "@/lib/validation/show-list";
import type { BandChip } from "@/lib/data/public/show-list-types";
import type { ShowTypeKind } from "@/lib/data/wording/shows";
import { listHref } from "@/lib/lists/address";
import { fallsOnDay, liesWithin } from "@/lib/order/date-range";
import { SITE_NAME } from "@/lib/site-config";
import { isWholeYears, parsePeriod, periodInSentence, periodPath, periodText, periodWords, type Period } from "./period";
import { monthDayText, monthDayWords, parseMonthDay, PLAIN_SHOW_LIST, SHOWS_LIST, showCountWords, showListChips, yearsWords, type MonthDay, type ShowListChip } from "./show-list";
import { KIND_KEYS, KIND_NAMES, isOfKind, kindPasses, tidyKinds, type KindKey, type ShowKinds } from "./show-kinds";
import { rollUpStyle } from "./roll-up";

/**
 * Show facts packed for the browser (HSA-600): one short word per show, not a labelled record, so
 * a page that filters 792 shows sends about 15 KB, not 75 KB. Each word is the id in base 36, a
 * dot, the date's known parts as digits (`1978`, `197805`, `19780513`; empty when the year is not
 * known, HSA-631), a dot, the band group's index in `BAND_GROUPS`, the kind (`s`, `i` or `o`),
 * and 1 or 0 for spoken word, a recording and a setlist.
 */
export type PackedFlags = string;

const KIND_CODES: Record<ShowTypeKind, string> = { studio: "s", interview: "i", other: "o" };
const KIND_OF_CODE: Record<string, ShowTypeKind> = { s: "studio", i: "interview", o: "other" };

const two = (n: number) => String(n).padStart(2, "0");

/** A show's date as packed digits: "1978", "197805", "19780513"; empty with no year. */
function packDate(show: Pick<ShowFlags, "year" | "month" | "day">): string {
  if (show.year === null) return "";
  if (show.month === null) return String(show.year);
  return `${show.year}${two(show.month)}${show.day === null ? "" : two(show.day)}`;
}

/** A part of a packed date: its digits from `start` to `end`, or null when the date stops before them. */
function datePart(date: string, start: number, end: number): number | null {
  return date.length >= end ? Number(date.slice(start, end)) : null;
}

export function packFlags(shows: readonly ShowFlags[]): PackedFlags {
  return shows
    .map((show) => `${show.id.toString(36)}.${packDate(show)}.${BAND_GROUPS.indexOf(show.group)}${KIND_CODES[show.kind]}${Number(show.spoken)}${Number(show.rec)}${Number(show.setlist)}`)
    .join(" ");
}

export function unpackFlags(packed: PackedFlags): ShowFlags[] {
  if (packed === "") return [];
  return packed.split(" ").map((word) => {
    const [id, date, facts] = word.split(".");
    return {
      id: parseInt(id, 36),
      year: datePart(date, 0, 4),
      month: datePart(date, 4, 6),
      day: datePart(date, 6, 8),
      group: BAND_GROUPS[Number(facts[0])],
      kind: KIND_OF_CODE[facts[1]],
      spoken: facts[2] === "1",
      rec: facts[3] === "1",
      setlist: facts[4] === "1",
    };
  });
}

/** What the browser knows of one show: enough to filter it, nothing to show. */
export interface ShowFlags {
  id: number;
  /** The year of the show's date; null when the year is not known. */
  year: number | null;
  /** The month of the show's date, 1 to 12; null when not known. */
  month: number | null;
  /** The day of the show's date; null when not known. */
  day: number | null;
  /** The show's band group (the group of its own band; Ad Hoc with none). */
  group: BandGroup;
  /** Studio session, interview, or any other show. */
  kind: ShowTypeKind;
  /** Spoken word: every public set is a Reading set (data-model item 195). */
  spoken: boolean;
  /** The show has a public recording. */
  rec: boolean;
  /** The show has a known setlist: a public set holds a public segment. */
  setlist: boolean;
}

/** The filters the browser applies. */
export interface BrowserFilter {
  /**
   * The date span (HSA-631): a year, a month, a day or a range, as the address names it. A show
   * passes when its whole known date lies inside (`passes`). Null: every date.
   */
  dates: Period | null;
  /**
   * A day of any year (`on=05-08`, HSA-672): a show passes when its month and day are this one
   * (`fallsOnDay`). Null: every day.
   */
  on: MonthDay | null;
  bands: BandGroup[];
  /** The kinds ticked; none means every kind. */
  kinds: KindKey[];
  rec: boolean;
  setlist: boolean;
}

/** No browser filter: every loaded show shows. */
export const NO_BROWSER_FILTER: BrowserFilter = { dates: null, on: null, bands: [], kinds: [], rec: false, setlist: false };

/** The date span of a `date` value: any period an address can name; null for none, or for a date the list cannot read. */
function datesOf(date: string): Period | null {
  return date ? parsePeriod(date) : null;
}

/** The day of an `on` value; null for none, or for a day the list cannot read. */
function dayOf(on: string): MonthDay | null {
  return on ? parseMonthDay(on) : null;
}

/** The browser filters of an address's query. Every readable date (HSA-631) and day of the year (HSA-672) is one of them. */
export function browserFilterOf(query: ShowListQuery): BrowserFilter {
  return { dates: datesOf(query.date), on: dayOf(query.on), bands: [...query.band], kinds: [...query.kind], rec: query.rec, setlist: query.setlist };
}

/**
 * The period a `/shows/<period>` path names (HSA-631), or null for any other path. Only the
 * period's own text counts (`periodText`): another way to write it is not a list address. Next.js
 * draws the page at its internal route, `/years/<period>`, so that path reads the same.
 */
export function periodOfPath(path: string): Period | null {
  const text = /^\/(?:shows|years)\/([^/]+)$/.exec(path)?.[1];
  const period = text ? parsePeriod(text) : null;
  return period && periodText(period) === text ? period : null;
}

/**
 * The show list's filter from its address (HSA-631): the path's period is the date span, else the
 * query's `date`; the query gives the other filters.
 */
export function listFilterOf(path: string, query: ShowListQuery): BrowserFilter {
  const filter = browserFilterOf(query);
  return { ...filter, dates: periodOfPath(path) ?? filter.dates };
}

/**
 * The one address of the show list under a filter (HSA-631): the date span as the path (one year,
 * month or day: `/shows/1979`; whole years: `/shows/1977-1979`; any other range:
 * `/shows/1978-05--1978-08`; no date: `/shows`), the other filters in the query.
 */
export function listFilterHref(filter: BrowserFilter): string {
  const path = filter.dates ? periodPath(filter.dates) : SHOWS_LIST.path;
  return listHref({ ...SHOWS_LIST, path }, withBrowserFilter(PLAIN_SHOW_LIST, { ...filter, dates: null }));
}

/** The date parts of a filter: the period and the day of any year. */
export type DateFilter = Pick<BrowserFilter, "dates" | "on">;

/**
 * The words of a filter's dates (HSA-672): the period ("1978", "May 1978", "1977 to 1979"), the day
 * of any year ("May 8"), or both ("May 8 in 1978"). Null with no date.
 */
export function datesWords({ dates, on }: DateFilter): string | null {
  if (on) return dates ? `${monthDayWords(on)} ${periodInSentence(dates)}` : monthDayWords(on);
  return dates ? periodWords(dates) : null;
}

/** The dates inside a sentence: "in 1978", "on May 13, 1978", "from 1977 to 1979", "on May 8", "on May 8 in 1978". */
export function datesInSentence({ dates, on }: DateFilter): string | null {
  if (on) return `on ${datesWords({ dates, on })}`;
  return dates ? periodInSentence(dates) : null;
}

/**
 * The show list's whole `<title>` for its dates (HSA-631, HSA-672): "Shows in 1978 – StillUnsung",
 * "Shows from 1977 to 1979 – StillUnsung", "Shows on May 8 – StillUnsung", or "Shows – StillUnsung"
 * with no date. The server's head and the page's own title after a filter change use it.
 */
export function listTitle(filter: DateFilter): string {
  const words = datesInSentence(filter);
  return `${words ? `Shows ${words}` : "Shows"} – ${SITE_NAME}`;
}

/**
 * The show list's large title for a filter (HSA-670): the words of its dates ("1978", "May 1978",
 * "1977 to 1979", "May 8"), or "Shows" with no date. The server's header and the header in the
 * browser use it, so the title follows the pills. It takes the whole filter: a later rule names
 * the other filters too (HSA-674).
 */
export function listHeadingName(filter: BrowserFilter): string {
  return datesWords(filter) ?? "Shows";
}

/** The address's query with these browser filters in place of its own. A date or a day the list cannot read stays. */
export function withBrowserFilter(query: ShowListQuery, filter: BrowserFilter): ShowListQuery {
  const ownDate = query.date && !datesOf(query.date) ? query.date : "";
  const date = filter.dates ? periodText(filter.dates) : ownDate;
  const ownDay = query.on && !dayOf(query.on) ? query.on : "";
  const on = filter.on ? monthDayText(filter.on) : ownDay;
  return { ...query, date, on, band: BAND_GROUPS.filter((group) => filter.bands.includes(group)), kind: tidyKinds(filter.kinds), rec: filter.rec, setlist: filter.setlist, page: 1 };
}

/** The query the server loads by: the address's query with no browser filter. */
export function serverQueryOf(query: ShowListQuery): ShowListQuery {
  return withBrowserFilter(query, NO_BROWSER_FILTER);
}

/** True when the two filters are the same. */
export function sameFilter(a: BrowserFilter, b: BrowserFilter): boolean {
  const dates = (f: BrowserFilter) => `${f.dates ? periodText(f.dates) : ""} ${f.on ? monthDayText(f.on) : ""}`;
  const set = (values: readonly string[]) => [...values].sort().join();
  return dates(a) === dates(b) && set(a.bands) === set(b.bands) && set(tidyKinds(a.kinds)) === set(tidyKinds(b.kinds)) && a.rec === b.rec && a.setlist === b.setlist;
}

/** The kinds a show is of, for the kind rule (`src/lib/shows/show-kinds.ts`). */
export function kindsOf(show: Pick<ShowFlags, "kind" | "spoken">): ShowKinds {
  return { studio: show.kind === "studio", interviews: show.kind === "interview", spoken: show.spoken };
}

/** One filter a count leaves out: each pill counts under every filter but its own. */
type Skip = "dates" | "bands" | "kinds";

/**
 * True when the show passes the filter: the one rule of the browser and of the style the server
 * draws (`hiddenCardsStyle`). The date span uses the archive's partial-date rule (`liesWithin`): a
 * show dated "1978" is in 1978 but not in May 1978. The day of any year uses the server's "on this
 * day" rule (`fallsOnDay`). `skip` leaves one filter out, for that pill's own counts; "dates"
 * leaves out the period and the day.
 */
export function passes(show: ShowFlags, filter: BrowserFilter, skip?: Skip): boolean {
  if (skip !== "kinds" && !kindPasses(kindsOf(show), filter.kinds)) return false;
  if (filter.rec && !show.rec) return false;
  if (filter.setlist && !show.setlist) return false;
  if (skip !== "dates" && filter.dates && !liesWithin(show, filter.dates.from, filter.dates.to)) return false;
  if (skip !== "dates" && filter.on && !fallsOnDay({ dateMonth: show.month, dateDay: show.day }, filter.on.month, filter.on.day)) return false;
  if (skip !== "bands" && filter.bands.length > 0 && !filter.bands.includes(show.group)) return false;
  return true;
}

/** The IDs of the shows that pass. */
export function shownIds(shows: readonly ShowFlags[], filter: BrowserFilter): Set<number> {
  return new Set(shows.flatMap((show) => (passes(show, filter) ? [show.id] : [])));
}

/** The counts of a list page's key facts (HSA-670). */
export interface ListFacts {
  shows: number;
  /** The shows with a known setlist. */
  setlists: number;
  /** The shows with a public recording. */
  recordings: number;
}

/**
 * The key facts of a show list (HSA-670): the shows that pass the filter, and how many of them have
 * a known setlist and a public recording. The same rule as the list's own filters (`passes`), so
 * the header of `/shows/1978` counts the shows the list shows with no other filter.
 */
export function listFacts(shows: readonly ShowFlags[], filter: BrowserFilter = NO_BROWSER_FILTER): ListFacts {
  const shown = shows.filter((show) => passes(show, filter));
  return { shows: shown.length, setlists: shown.filter((show) => show.setlist).length, recordings: shown.filter((show) => show.rec).length };
}

/**
 * A section of server-drawn cards (a year of the shows page) and the shows in it. A year of the
 * show list holds its months (HSA-671): then its shows are its months' shows, and `ids` is empty.
 */
export interface CardSection {
  key: string;
  ids: number[];
  /** The rows of the section that hold more than one show (`rolledIds`), each by its shows' IDs. */
  rolls?: number[][];
  /** The months of a year of the show list, each a section of its own, in the list's order. */
  months?: CardSection[];
}

/** The shows of a section: its own, or its months'. */
function sectionIds(section: CardSection): number[] {
  return section.months ? section.months.flatMap(sectionIds) : section.ids;
}

/**
 * Which headings the show list shows for a filter (HSA-671; plan log, 2026-12-30): a heading for
 * each month when the filter's dates lie inside one year, else a heading for each year. The same
 * rule on both servers and in the browser: it decides the style (`hiddenCardsStyle`).
 */
export function listHeadings(filter: BrowserFilter): "year" | "month" {
  return filter.dates && filter.dates.from.year === filter.dates.to.year ? "month" : "year";
}

/**
 * The style of a section's heading count when a filter hides some of its shows: the count the
 * server drew hides, and the count left shows in its place (`data-count-of`).
 */
function countStyle(section: CardSection, left: number): string {
  const count = `[data-count-of="${section.key}"]`;
  return `${count}>*{display:none!important}${count}::after{content:"${showCountWords(left)}"}`;
}

/**
 * The style that hides server-drawn shows in place (HSA-594, HSA-608): each show that is not
 * shown (`data-show-card`), each section left with no show (`data-card-group`), and the list's key
 * when no section is left (`data-setlist-key`, HSA-638). A rolled-up row keeps the dates and the
 * count of the shows left in it (`rollUpStyle`, HSA-671). The show list's headings (HSA-671) are
 * its months' with `headings` "month" (`listHeadings`), else its years'; each counts the shows
 * left. Null when nothing changes. The server draws it too, so a filtered address works with no
 * script.
 */
export function hiddenCardsStyle(flags: readonly ShowFlags[], shown: ReadonlySet<number>, sections: readonly CardSection[], headings: "year" | "month" = "year"): string | null {
  const months = sections.flatMap((section) => section.months ?? []);
  const empty = sections.filter((section) => sectionIds(section).every((id) => !shown.has(id)));
  const hidden = [
    ...flags.filter((one) => !shown.has(one.id)).map((one) => `[data-show-card="${one.id}"]`),
    ...[...empty, ...months.filter((month) => month.ids.every((id) => !shown.has(id)))].map((section) => `[data-card-group="${section.key}"]`),
    ...(empty.length > 0 && empty.length === sections.length ? ['[data-setlist-key="list"]'] : []),
  ];
  const rolls = rollUpStyle(
    [...sections, ...months].flatMap((section) => section.rolls ?? []),
    shown,
  );
  const counts = [...sections, ...months].flatMap((section) => {
    const ids = sectionIds(section);
    const left = ids.filter((id) => shown.has(id)).length;
    return left > 0 && left < ids.length ? [countStyle(section, left)] : [];
  });
  // The list draws the years' headings; the months' show in their place (`line-month` in `globals.css`).
  const level = headings === "month" && months.length > 0 ? ["[data-year-heading]{display:none!important}[data-month-heading]{display:flex!important}"] : [];
  // "!important": a row's own class sets its display (`show-line`), and must not win.
  const rules = [...(hidden.length > 0 ? [`${hidden.join(",")}{display:none!important}`] : []), ...rolls, ...counts, ...level];
  return rules.length > 0 ? rules.join("") : null;
}

/** Each year's count of shows under every filter but the dates, in year order. Years with no show that passes are left out. */
export function yearCounts(shows: readonly ShowFlags[], filter: BrowserFilter): { year: number; count: number }[] {
  const counts = new Map<number, number>();
  for (const show of shows) if (show.year !== null && passes(show, filter, "dates")) counts.set(show.year, (counts.get(show.year) ?? 0) + 1);
  return [...counts].sort(([a], [b]) => a - b).map(([year, count]) => ({ year, count }));
}

/** One year of the Dates picker: its count of shows under every filter but the dates. */
export interface YearCount {
  year: number;
  count: number;
}

/** Every year with a show, earliest first: the Dates picker's years, and the steps of a year's header (`periodSteps`). */
export function yearsWithShows(shows: readonly ShowFlags[]): number[] {
  return [...new Set(shows.flatMap((show) => (show.year === null ? [] : [show.year])))].sort((a, b) => a - b);
}

/** The six band groups, each with its count under every filter but the band choice. */
export function bandCounts(shows: readonly ShowFlags[], filter: BrowserFilter): BandChip[] {
  const counts = new Map<BandGroup, number>();
  for (const show of shows) if (passes(show, filter, "bands")) counts.set(show.group, (counts.get(show.group) ?? 0) + 1);
  return BAND_GROUPS.map((group) => ({ value: group, label: BAND_GROUP_LABELS[group], count: counts.get(group) ?? 0, chosen: filter.bands.includes(group) }));
}

/** The four kinds, each with its count under every filter but the kinds. A show of two kinds counts under both. */
export function kindCounts(shows: readonly ShowFlags[], filter: BrowserFilter): { value: KindKey; label: string; count: number; chosen: boolean }[] {
  const passing = shows.filter((show) => passes(show, filter, "kinds")).map(kindsOf);
  return KIND_KEYS.map((key) => ({ value: key, label: KIND_NAMES[key], count: passing.filter((show) => isOfKind(show, key)).length, chosen: filter.kinds.includes(key) }));
}

/**
 * The words of the pills (HSA-593): a pill in use names its value ("1976–1978", "May 1978",
 * "May 8", "Comfort", "2 bands", "Studio sessions", "2 kinds"); a pill not in use names its filter
 * ("Dates", HSA-672).
 */
export function pillWords(filter: BrowserFilter): { dates: string; bands: string; kinds: string } {
  const kinds = tidyKinds(filter.kinds);
  const { dates, on } = filter;
  return {
    dates: dates && !on && isWholeYears(dates) ? yearsWords({ from: dates.from.year, to: dates.to.year }) : (datesWords(filter) ?? "Dates"),
    bands: filter.bands.length === 0 ? "Band" : filter.bands.length === 1 ? BAND_GROUP_LABELS[filter.bands[0]] : `${filter.bands.length} bands`,
    kinds: kinds.length === 0 ? "Kind of show" : kinds.length === 1 ? KIND_NAMES[kinds[0]] : `${kinds.length} kinds`,
  };
}

/** The keys of the chips that only a link sets: no pill has them. */
const LINK_CHIP_KEYS = ["song", "who", "place", "all"];

/**
 * The chips of the filters that only a link sets (HSA-593), for beside Clear: a song, a band or
 * person, a place, a date or a day the list cannot read, the shows that weren't. A readable day of
 * the year is the Dates pill's (HSA-672). Each chip's address drops its own filter and keeps the
 * pills' filters.
 */
export function linkChips(query: ShowListQuery): ShowListChip[] {
  return showListChips(query).filter((chip) => LINK_CHIP_KEYS.includes(chip.key) || (chip.key === "date" && !datesOf(query.date)) || (chip.key === "on" && !dayOf(query.on)));
}
