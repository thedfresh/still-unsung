/**
 * The shows list's browser filters (HSA-591, HSA-593): the pills of the pill row (Years, Band,
 * Kind of show, Has a recording, Has a setlist). The server works out a few facts about each show
 * once (`ShowFlags`, by the rules of `src/lib/data/shows/public-list.ts`); the page then hides and
 * shows rows by comparing those facts, with no request to the server. The filters a link sets (a
 * song, a band or person, a place, a day of the year, a date that is not a range of years, the
 * shows that weren't) stay on the server: they choose which shows load. Pure: no database, no React.
 */
import { BAND_GROUPS, BAND_GROUP_LABELS, type BandGroup } from "@/lib/band-group";
import type { ShowListQuery, YearSpan } from "@/lib/validation/show-list";
import type { BandChip } from "@/lib/data/public/show-list-types";
import type { ShowTypeKind } from "@/lib/data/wording/shows";
import { listHref } from "@/lib/lists/address";
import { PLAIN_SHOW_LIST, SHOWS_LIST, showListChips, yearRange, yearsWords, type ShowListChip } from "./show-list";
import { KIND_KEYS, KIND_NAMES, isOfKind, kindPasses, tidyKinds, type KindKey, type ShowKinds } from "./show-kinds";

/**
 * Show facts packed for the browser (HSA-600): one short word per show, not a labelled record, so
 * a page that filters 792 shows sends about 10 KB, not 75 KB. Each word is the id in base 36, a
 * dot, the year (empty when not known), a dot, the band group's index in `BAND_GROUPS`, the kind
 * (`s`, `i` or `o`), and 1 or 0 for spoken word, a recording and a setlist.
 */
export type PackedFlags = string;

const KIND_CODES: Record<ShowTypeKind, string> = { studio: "s", interview: "i", other: "o" };
const KIND_OF_CODE: Record<string, ShowTypeKind> = { s: "studio", i: "interview", o: "other" };

export function packFlags(shows: readonly ShowFlags[]): PackedFlags {
  return shows
    .map((show) => `${show.id.toString(36)}.${show.year ?? ""}.${BAND_GROUPS.indexOf(show.group)}${KIND_CODES[show.kind]}${Number(show.spoken)}${Number(show.rec)}${Number(show.setlist)}`)
    .join(" ");
}

export function unpackFlags(packed: PackedFlags): ShowFlags[] {
  if (packed === "") return [];
  return packed.split(" ").map((word) => {
    const [id, year, facts] = word.split(".");
    return {
      id: parseInt(id, 36),
      year: year === "" ? null : Number(year),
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
  years: { from: number; to: number } | null;
  bands: BandGroup[];
  /** The kinds ticked; none means every kind. */
  kinds: KindKey[];
  rec: boolean;
  setlist: boolean;
}

/** No browser filter: every loaded show shows. */
export const NO_BROWSER_FILTER: BrowserFilter = { years: null, bands: [], kinds: [], rec: false, setlist: false };

/** The browser filters of an address. A date that is not a range of years is a server filter, not one of these. */
export function browserFilterOf(query: ShowListQuery): BrowserFilter {
  return { years: yearRange(query.date), bands: [...query.band], kinds: [...query.kind], rec: query.rec, setlist: query.setlist };
}

/** The browser filters of a year, month or day page's address (HSA-594): the page's period is its years, so the address's own date is left out. */
export function periodFilterOf(query: ShowListQuery): BrowserFilter {
  return { ...browserFilterOf(query), years: null };
}

/** The address of a year, month or day page with the pills' filters: `/shows/1978?band=comfort`. */
export function periodFilterHref(path: string, filter: BrowserFilter): string {
  return listHref({ ...SHOWS_LIST, path }, withBrowserFilter(PLAIN_SHOW_LIST, { ...filter, years: null }));
}

/** The shows page with the pills' filters and these years: where a period page's Years panel goes (HSA-594). */
export function showsWithYearsHref(filter: BrowserFilter, years: BrowserFilter["years"]): string {
  return listHref(SHOWS_LIST, withBrowserFilter(PLAIN_SHOW_LIST, { ...filter, years }));
}

/** The address's query with these browser filters in place of its own. A date that is not a range of years stays. */
export function withBrowserFilter(query: ShowListQuery, filter: BrowserFilter): ShowListQuery {
  const ownDate = query.date && !yearRange(query.date) ? query.date : "";
  const date = filter.years ? `${filter.years.from}--${filter.years.to}` : ownDate;
  return { ...query, date, band: BAND_GROUPS.filter((group) => filter.bands.includes(group)), kind: tidyKinds(filter.kinds), rec: filter.rec, setlist: filter.setlist, page: 1 };
}

/** The query the server loads by: the address's query with no browser filter. */
export function serverQueryOf(query: ShowListQuery): ShowListQuery {
  return withBrowserFilter(query, NO_BROWSER_FILTER);
}

/** True when the two filters are the same. */
export function sameFilter(a: BrowserFilter, b: BrowserFilter): boolean {
  const years = (f: BrowserFilter) => (f.years ? `${f.years.from}--${f.years.to}` : "");
  const set = (values: readonly string[]) => [...values].sort().join();
  return years(a) === years(b) && set(a.bands) === set(b.bands) && set(tidyKinds(a.kinds)) === set(tidyKinds(b.kinds)) && a.rec === b.rec && a.setlist === b.setlist;
}

/** The kinds a show is of, for the kind rule (`src/lib/shows/show-kinds.ts`). */
export function kindsOf(show: Pick<ShowFlags, "kind" | "spoken">): ShowKinds {
  return { studio: show.kind === "studio", interviews: show.kind === "interview", spoken: show.spoken };
}

/** One filter a count leaves out: each pill counts under every filter but its own. */
type Skip = "years" | "bands" | "kinds";

/** True when the show passes the filter. `skip` leaves one filter out, for that pill's own counts. */
export function passes(show: ShowFlags, filter: BrowserFilter, skip?: Skip): boolean {
  if (skip !== "kinds" && !kindPasses(kindsOf(show), filter.kinds)) return false;
  if (filter.rec && !show.rec) return false;
  if (filter.setlist && !show.setlist) return false;
  if (skip !== "years" && filter.years && (show.year === null || show.year < filter.years.from || show.year > filter.years.to)) return false;
  if (skip !== "bands" && filter.bands.length > 0 && !filter.bands.includes(show.group)) return false;
  return true;
}

/** The IDs of the shows that pass. */
export function shownIds(shows: readonly ShowFlags[], filter: BrowserFilter): Set<number> {
  return new Set(shows.flatMap((show) => (passes(show, filter) ? [show.id] : [])));
}

/** A section of server-drawn cards (a month of a period page, a year of the shows page) and the shows in it. */
export interface CardSection {
  key: string;
  ids: number[];
}

/**
 * The style that hides server-drawn cards in place (HSA-594, HSA-608): each card whose show is not
 * shown (`data-show-card`), and each section left with no card (`data-card-group`). Null when
 * nothing hides. The server draws it too, so a filtered address works with no script.
 */
export function hiddenCardsStyle(flags: readonly ShowFlags[], shown: ReadonlySet<number>, sections: readonly CardSection[]): string | null {
  const hidden = [
    ...flags.filter((one) => !shown.has(one.id)).map((one) => `[data-show-card="${one.id}"]`),
    ...sections.filter((section) => section.ids.every((id) => !shown.has(id))).map((section) => `[data-card-group="${section.key}"]`),
  ];
  return hidden.length > 0 ? `${hidden.join(",")}{display:none}` : null;
}

/** Each year's count of shows under every filter but the years, in year order. Years with no show that passes are left out. */
export function yearCounts(shows: readonly ShowFlags[], filter: BrowserFilter): { year: number; count: number }[] {
  const counts = new Map<number, number>();
  for (const show of shows) if (show.year !== null && passes(show, filter, "years")) counts.set(show.year, (counts.get(show.year) ?? 0) + 1);
  return [...counts].sort(([a], [b]) => a - b).map(([year, count]) => ({ year, count }));
}

/** One year of the Years pill: its count of shows under every filter but the years. */
export interface YearCount {
  year: number;
  count: number;
}

/**
 * The year chart's bars (HSA-593, HSA-618): every year of the span, earliest first, each with its
 * count under every filter but the years. A year with no show that passes keeps its place at 0, so
 * the bars stay put while the other filters change. `hasShows` is false for a year with no show at
 * all: the chart draws a gap there, with no link.
 */
export function yearBars(shows: readonly ShowFlags[], filter: BrowserFilter, span: YearSpan): (YearCount & { hasShows: boolean })[] {
  const counts = new Map(yearCounts(shows, filter).map((one) => [one.year, one.count]));
  const years = new Set(shows.map((show) => show.year));
  return Array.from({ length: span.last - span.first + 1 }, (_, i) => span.first + i).map((year) => ({ year, count: counts.get(year) ?? 0, hasShows: years.has(year) }));
}

/**
 * The choices of the Years pill's two pickers (HSA-618): only the years that have a show, earliest
 * first, each with its count under every filter but the years. `keep` adds years the pickers must
 * hold, such as the ends of a span an old address chose; they count 0 when no show is in them.
 */
export function yearChoices(shows: readonly ShowFlags[], filter: BrowserFilter, keep: readonly number[] = []): YearCount[] {
  const counts = new Map(yearCounts(shows, filter).map((one) => [one.year, one.count]));
  const years = new Set(keep);
  for (const show of shows) if (show.year !== null) years.add(show.year);
  return [...years].sort((a, b) => a - b).map((year) => ({ year, count: counts.get(year) ?? 0 }));
}

/** A picker's words for a year (HSA-618): "1977 (34)". */
export function yearChoiceWords(choice: YearCount): string {
  return `${choice.year} (${choice.count})`;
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
 * The words of the pills that open a panel (HSA-593): a pill in use names its value ("1976–1978",
 * "Comfort", "2 bands", "Studio sessions", "2 kinds"); a pill not in use names its filter.
 */
export function pillWords(filter: BrowserFilter): { years: string; bands: string; kinds: string } {
  const kinds = tidyKinds(filter.kinds);
  return {
    years: filter.years ? yearsWords(filter.years) : "Years",
    bands: filter.bands.length === 0 ? "Band" : filter.bands.length === 1 ? BAND_GROUP_LABELS[filter.bands[0]] : `${filter.bands.length} bands`,
    kinds: kinds.length === 0 ? "Kind of show" : kinds.length === 1 ? KIND_NAMES[kinds[0]] : `${kinds.length} kinds`,
  };
}

/** The keys of the chips that only a link sets: no pill has them. */
const LINK_CHIP_KEYS = ["song", "who", "place", "on", "all"];

/**
 * The chips of the filters that only a link sets (HSA-593), for beside Clear: a song, a band or
 * person, a place, a day of the year, a date that is not a range of years, the shows that weren't.
 * Each chip's address drops its own filter and keeps the pills' filters.
 */
export function linkChips(query: ShowListQuery): ShowListChip[] {
  return showListChips(query).filter((chip) => LINK_CHIP_KEYS.includes(chip.key) || (chip.key === "date" && !yearRange(query.date)));
}
