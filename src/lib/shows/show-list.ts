/**
 * Addresses and words of the public show list (HSA-251). Pure: no database, no React. Every
 * filter lives in the address, so a filtered list is a link and works with no JavaScript.
 */
import { BAND_GROUP_LABELS } from "@/lib/band-group";
import { isPlainList, listHref, type ListAddress } from "@/lib/lists/address";
import { isSingle, parsePeriod, periodPath, periodWords } from "@/lib/shows/period";
import type { ShowListQuery } from "@/lib/validation/show-list";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** The time zone of "today" for the shows on this day: US Pacific time. */
export const TODAY_TIME_ZONE = "America/Los_Angeles";
/** The time zone in words, for the page. */
export const TODAY_TIME_ZONE_WORDS = "Pacific time";

export interface MonthDay {
  month: number;
  day: number;
}

/** "05-13" as a month and day. Null for any other text or an impossible day (February 29 is allowed). */
export function parseMonthDay(text: string): MonthDay | null {
  const match = /^(\d{2})-(\d{2})$/.exec(text);
  if (!match) return null;
  const month = Number(match[1]);
  const day = Number(match[2]);
  if (month < 1 || month > 12 || day < 1) return null;
  // A leap year, so February 29 is a real day.
  return day <= new Date(Date.UTC(2000, month, 0)).getUTCDate() ? { month, day } : null;
}

/** A month and day as address text: "05-13". */
export function monthDayText(on: MonthDay): string {
  return `${String(on.month).padStart(2, "0")}-${String(on.day).padStart(2, "0")}`;
}

/** A month and day in words: "May 13". */
export function monthDayWords(on: MonthDay): string {
  return `${MONTHS[on.month - 1]} ${on.day}`;
}

/** Today's month and day in the archive's time zone. */
export function todayMonthDay(now: Date = new Date()): MonthDay {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: TODAY_TIME_ZONE, month: "numeric", day: "numeric" }).formatToParts(now);
  const part = (type: string) => Number(parts.find((one) => one.type === type)?.value);
  return { month: part("month"), day: part("day") };
}

/** The empty query: the whole list, page 1. Studio sessions and interviews are in it (HSA-584). */
export const PLAIN_SHOW_LIST: ShowListQuery = {
  band: [],
  date: "",
  on: "",
  place: "",
  who: "",
  song: "",
  all: false,
  studio: true,
  interviews: true,
  rec: false,
  setlist: false,
  page: 1,
};

/** The show list: `/shows`. Every key but the page is a filter; a filtered view is not indexed. */
export const SHOWS_LIST: ListAddress<ShowListQuery> = {
  path: "/shows",
  defaults: PLAIN_SHOW_LIST,
  filters: ["band", "date", "on", "place", "who", "song", "all", "studio", "interviews", "rec", "setlist"],
};

/**
 * A typed year, month or date with no other filter goes straight to its page (A2.3, D1):
 * `/shows?date=1978` answers with the address `/shows/1978`. Null when the query is anything else,
 * a range included, even a range of one year (`1978--1978`, from the Years panel): it stays on the list.
 */
export function periodRedirect(query: ShowListQuery): string | null {
  if (!query.date || query.date.includes("--") || query.page > 1) return null;
  if (!isPlainList(SHOWS_LIST, { ...query, date: "" })) return null;
  const period = parsePeriod(query.date);
  return period && isSingle(period) ? periodPath(period) : null;
}

/** The years of a `date` that is a range of whole years ("1976--1984", "1978"), else null. */
export function yearRange(date: string): { from: number; to: number } | null {
  const period = date ? parsePeriod(date) : null;
  if (!period || period.from.month !== null || period.to.month !== null) return null;
  return { from: period.from.year, to: period.to.year };
}

/** A range of years in words: "1976–1984", or "1978" for one year. */
function yearsWords(range: { from: number; to: number }): string {
  return range.from === range.to ? String(range.from) : `${range.from}–${range.to}`;
}

/** One active filter as a removable chip: its words and the address without it. */
export interface ShowListChip {
  /** The key in the address; for a band chip, the band group. */
  key: string;
  label: string;
  /** The list without this filter. */
  href: string;
}

/**
 * The chips of the active filters (HSA-584), in the bar's order: the years, each band, each
 * switch turned from its default, then the filters that only a link sets (song, band or person,
 * place, day of the year, the shows that weren't). Each chip's address drops only its own filter.
 */
export function showListChips(query: ShowListQuery): ShowListChip[] {
  const without = (change: Partial<ShowListQuery>) => listHref(SHOWS_LIST, { ...query, page: 1, ...change });
  const out: ShowListChip[] = [];
  if (query.date) {
    const years = yearRange(query.date);
    const period = parsePeriod(query.date);
    const label = years ? `Years ${yearsWords(years)}` : period ? `Date: ${periodWords(period)}` : `Date: “${query.date}”`;
    out.push({ key: "date", label, href: without({ date: "" }) });
  }
  for (const group of query.band) {
    out.push({ key: group, label: BAND_GROUP_LABELS[group], href: without({ band: query.band.filter((one) => one !== group) }) });
  }
  if (!query.studio) out.push({ key: "studio", label: "No studio sessions", href: without({ studio: true }) });
  if (!query.interviews) out.push({ key: "interviews", label: "No interviews", href: without({ interviews: true }) });
  if (query.rec) out.push({ key: "rec", label: "With a recording", href: without({ rec: false }) });
  if (query.setlist) out.push({ key: "setlist", label: "With a known setlist", href: without({ setlist: false }) });
  if (query.song) out.push({ key: "song", label: `Song: ${query.song}`, href: without({ song: "" }) });
  if (query.who) out.push({ key: "who", label: `Band or person: ${query.who}`, href: without({ who: "" }) });
  if (query.place) out.push({ key: "place", label: `Place: ${query.place}`, href: without({ place: "" }) });
  if (query.on) {
    const on = parseMonthDay(query.on);
    out.push({ key: "on", label: on ? `On ${monthDayWords(on)}` : `On “${query.on}”`, href: without({ on: "" }) });
  }
  if (query.all) out.push({ key: "all", label: "With the shows that weren't", href: without({ all: false }) });
  return out;
}

/** The Years button: "Years", or "Years 1976–1984" with a range of years chosen. */
export function yearsButtonWords(query: ShowListQuery): string {
  const years = yearRange(query.date);
  return years ? `Years ${yearsWords(years)}` : "Years";
}

/** The Band button: "Band", "Band: Comfort", or "Band: Comfort + 1" with several groups chosen. */
export function bandButtonWords(query: ShowListQuery): string {
  const [first, ...rest] = query.band;
  if (!first) return "Band";
  return `Band: ${BAND_GROUP_LABELS[first]}${rest.length > 0 ? ` + ${rest.length}` : ""}`;
}

/** How many switches of More filters are turned from their default. */
export function changedSwitches(query: ShowListQuery): number {
  return [!query.studio, !query.interviews, query.rec, query.setlist].filter(Boolean).length;
}

/** The More filters button: "More filters", or "More filters (1)". */
export function moreButtonWords(query: ShowListQuery): string {
  const changed = changedSwitches(query);
  return changed > 0 ? `More filters (${changed})` : "More filters";
}

/** A number of shows in words: "1 show", "120 shows". */
export function showCountWords(total: number): string {
  return `${total} ${total === 1 ? "show" : "shows"}`;
}
