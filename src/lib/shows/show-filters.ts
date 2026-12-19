/**
 * The shows list's browser filters (HSA-591): Years, Band and the switches of More filters. The
 * server works out a few facts about each show once (`ShowFlags`, by the rules of
 * `src/lib/data/shows/public-list.ts`); the page then hides and shows cards by comparing those
 * facts, with no request to the server. The filters a link sets (a song, a band or person, a
 * place, a day of the year, a date that is not a range of years, the shows that weren't) stay on
 * the server: they choose which shows load. Pure: no database, no React.
 */
import { BAND_GROUPS, BAND_GROUP_LABELS, type BandGroup } from "@/lib/band-group";
import type { ShowListQuery } from "@/lib/validation/show-list";
import type { BandChip } from "@/lib/data/public/show-list-types";
import type { ShowTypeKind } from "@/lib/data/wording/shows";
import { yearRange } from "./show-list";
import { ALL_KINDS, KIND_KEYS, kindPasses, type KindChoices, type ShowKinds } from "./show-kinds";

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
  kinds: KindChoices;
  rec: boolean;
  setlist: boolean;
}

/** No browser filter: every loaded show shows. */
export const NO_BROWSER_FILTER: BrowserFilter = { years: null, bands: [], kinds: ALL_KINDS, rec: false, setlist: false };

/** The browser filters of an address. A date that is not a range of years is a server filter, not one of these. */
export function browserFilterOf(query: ShowListQuery): BrowserFilter {
  return { years: yearRange(query.date), bands: [...query.band], kinds: { studio: query.studio, interviews: query.interviews, spoken: query.spoken }, rec: query.rec, setlist: query.setlist };
}

/** The address's query with these browser filters in place of its own. A date that is not a range of years stays. */
export function withBrowserFilter(query: ShowListQuery, filter: BrowserFilter): ShowListQuery {
  const ownDate = query.date && !yearRange(query.date) ? query.date : "";
  const date = filter.years ? `${filter.years.from}--${filter.years.to}` : ownDate;
  return { ...query, date, band: [...filter.bands], ...filter.kinds, rec: filter.rec, setlist: filter.setlist, page: 1 };
}

/** The query the server loads by: the address's query with no browser filter. */
export function serverQueryOf(query: ShowListQuery): ShowListQuery {
  return withBrowserFilter(query, NO_BROWSER_FILTER);
}

/** True when the two filters are the same. */
export function sameFilter(a: BrowserFilter, b: BrowserFilter): boolean {
  const years = (f: BrowserFilter) => (f.years ? `${f.years.from}--${f.years.to}` : "");
  return years(a) === years(b) && [...a.bands].sort().join() === [...b.bands].sort().join() && KIND_KEYS.every((key) => a.kinds[key] === b.kinds[key]) && a.rec === b.rec && a.setlist === b.setlist;
}

/** The kinds a show is of, for the kind rule (`src/lib/shows/show-kinds.ts`). */
export function kindsOf(show: Pick<ShowFlags, "kind" | "spoken">): ShowKinds {
  return { studio: show.kind === "studio", interviews: show.kind === "interview", spoken: show.spoken };
}

/**
 * True when the show passes the filter. `skip` leaves one filter out: the year chart counts under
 * every filter but the years, and each band's count under every filter but the band choice.
 */
export function passes(show: ShowFlags, filter: BrowserFilter, skip?: "years" | "bands"): boolean {
  if (!kindPasses(kindsOf(show), filter.kinds)) return false;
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

/** Each year's count of shows under every filter but the years, in year order: the year chart. */
export function yearCounts(shows: readonly ShowFlags[], filter: BrowserFilter): { year: number; count: number }[] {
  const counts = new Map<number, number>();
  for (const show of shows) if (show.year !== null && passes(show, filter, "years")) counts.set(show.year, (counts.get(show.year) ?? 0) + 1);
  return [...counts].sort(([a], [b]) => a - b).map(([year, count]) => ({ year, count }));
}

/** The six band groups, each with its count under every filter but the band choice. */
export function bandCounts(shows: readonly ShowFlags[], filter: BrowserFilter): BandChip[] {
  const counts = new Map<BandGroup, number>();
  for (const show of shows) if (passes(show, filter, "bands")) counts.set(show.group, (counts.get(show.group) ?? 0) + 1);
  return BAND_GROUPS.map((group) => ({ value: group, label: BAND_GROUP_LABELS[group], count: counts.get(group) ?? 0, chosen: filter.bands.includes(group) }));
}

/** True when the query holds a filter only the server applies (a link's song, band or person, place, day, a date that is not a range of years, the shows that weren't). */
export function hasLinkFilter(query: ShowListQuery): boolean {
  return Boolean((query.date && !yearRange(query.date)) || query.song || query.who || query.place || query.on || query.all);
}

/** True when any filter is set (HSA-592): the shows page lists shows only then. */
export function hasAnyFilter(query: ShowListQuery, filter: BrowserFilter): boolean {
  return hasLinkFilter(query) || !sameFilter(filter, NO_BROWSER_FILTER);
}

/**
 * The Years dropdowns' choices (HSA-592): every year of the loaded shows, earliest first, each with
 * its count under every filter but the years. A year stays a choice when another filter takes its
 * count to 0, so a chosen year never drops out of its dropdown.
 */
export function yearOptions(shows: readonly ShowFlags[], filter: BrowserFilter): { year: number; count: number }[] {
  const counts = new Map(yearCounts(shows, filter).map((one) => [one.year, one.count]));
  const years = [...new Set(shows.flatMap((show) => (show.year === null ? [] : [show.year])))].sort((a, b) => a - b);
  return years.map((year) => ({ year, count: counts.get(year) ?? 0 }));
}
