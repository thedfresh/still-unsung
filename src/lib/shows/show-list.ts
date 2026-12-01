/**
 * Addresses and words of the public show list (HSA-251). Pure: no database, no React. Every
 * filter lives in the address, so a filtered list is a link and works with no JavaScript.
 */
import { parsePeriod, periodPath, periodWords } from "@/lib/shows/period";
import type { ShowListQuery } from "@/lib/validation/show-list";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** The time zone of "today" for the shows on this day. The archive's shows are mostly in the United States. */
export const TODAY_TIME_ZONE = "America/New_York";
/** The time zone in words, for the page. */
export const TODAY_TIME_ZONE_WORDS = "New York time";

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

/** The empty query: the whole list, page 1. */
export const PLAIN_SHOW_LIST: ShowListQuery = { band: [], date: "", on: "", place: "", who: "", song: "", all: false, page: 1 };

/** The address of the show list with these filters. A default value stays out of the address. */
export function showListHref(query: Partial<ShowListQuery>): string {
  const params = new URLSearchParams();
  for (const band of query.band ?? []) params.append("band", band);
  for (const key of ["date", "on", "place", "who", "song"] as const) {
    const value = query[key];
    if (value) params.set(key, value);
  }
  if (query.all) params.set("all", "1");
  if (query.page && query.page > 1) params.set("page", String(query.page));
  const text = params.toString();
  return text ? `/shows?${text}` : "/shows";
}

/** True when the list has no filter: only that list (any page) is indexed. */
export function isPlainShowList(query: ShowListQuery): boolean {
  return query.band.length === 0 && !query.date && !query.on && !query.place && !query.who && !query.song && !query.all;
}

/**
 * A typed year, month, date or range with no other filter goes straight to its page (A2.3, D1):
 * `/shows?date=1978` answers with the address `/1978`. Null when the query is anything else.
 */
export function periodRedirect(query: ShowListQuery): string | null {
  if (!query.date || query.page > 1) return null;
  if (!isPlainShowList({ ...query, date: "" })) return null;
  const period = parsePeriod(query.date);
  return period ? periodPath(period) : null;
}

/** The filters in words, for the heading line: "in 1978 · place “Fillmore”". Empty for none. */
export function filterWords(query: ShowListQuery): string[] {
  const out: string[] = [];
  const period = query.date ? parsePeriod(query.date) : null;
  if (period) out.push(`in ${periodWords(period)}`);
  else if (query.date) out.push(`date “${query.date}” (not a date the list can read)`);
  const on = query.on ? parseMonthDay(query.on) : null;
  if (on) out.push(`on ${monthDayWords(on)} of any year`);
  if (query.place) out.push(`place “${query.place}”`);
  if (query.who) out.push(`band or person “${query.who}”`);
  if (query.song) out.push(`song “${query.song}”`);
  return out;
}
