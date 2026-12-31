/**
 * Addresses and words of the public show list (HSA-251). Pure: no database, no React. Every
 * filter lives in the address, so a filtered list is a link and works with no JavaScript.
 */
import { isPlainList, type ListAddress } from "@/lib/lists/address";
import { isSingle, parsePeriod, periodPath } from "@/lib/shows/period";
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

/** The empty query: the whole list, page 1. Every kind of show is in it (HSA-584, HSA-593). */
export const PLAIN_SHOW_LIST: ShowListQuery = {
  band: [],
  date: "",
  on: "",
  place: "",
  who: "",
  song: "",
  all: false,
  kind: [],
  rec: false,
  setlist: false,
  unread: [],
  page: 1,
};

/** The show list: `/shows`. Every key but the page is a filter; a filtered view is not indexed. */
export const SHOWS_LIST: ListAddress<ShowListQuery> = {
  path: "/shows",
  defaults: PLAIN_SHOW_LIST,
  filters: ["band", "date", "on", "place", "who", "song", "all", "kind", "rec", "setlist", "unread"],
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

/** A range of years in words: "1976–1984", or "1978" for one year. The Dates pill uses it. */
export function yearsWords(range: { from: number; to: number }): string {
  return range.from === range.to ? String(range.from) : `${range.from}–${range.to}`;
}

/** A number of shows in words: "1 show", "120 shows". */
export function showCountWords(total: number): string {
  return `${total} ${total === 1 ? "show" : "shows"}`;
}

/** The pill row's count (HSA-593): "213 of 792 shows", or "792 shows" when every show passes. */
export function shownOfWords(shown: number, total: number): string {
  return shown === total ? showCountWords(total) : `${shown} of ${showCountWords(total)}`;
}

/** The button at the foot of a phone's filter sheet (HSA-598): "Show 213 shows", or "No show matches". */
export function sheetButtonWords(shown: number): string {
  return shown === 0 ? "No show matches" : `Show ${showCountWords(shown)}`;
}

/**
 * The words of the show list's pickers (HSA-679): each button's name, the words in its search
 * box, the groups of the Band or player list, and the mark on a name that a band and a person share.
 */
export const SHOW_PICK_WORDS = {
  label: { who: "Band or player", place: "Place", song: "Song" },
  find: { who: "Find a band or a player", place: "Find a place", song: "Find a song" },
  bands: "Bands",
  people: "People",
  asBand: (name: string) => `${name} (band)`,
  asPerson: (name: string) => `${name} (person)`,
  /** The line of a picker whose pick leaves no show among the other filters. */
  noShow: "No show matches this name and the other filters.",
  loading: "Loading the names…",
  failed: "The names did not load. Close the picker and open it again.",
  /** The Venue button of a place's bar (HSA-676): its label, and its search box for `count` venues. */
  venue: "Venue",
  findVenue: (count: number) => `Search ${count} ${count === 1 ? "venue" : "venues"}`,
} as const;
