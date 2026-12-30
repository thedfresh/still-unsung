/**
 * Plain words for the public lists and record pages. Pure: no database, no React.
 */
import { publicDate, type DateParts } from "./dates";
import { showsText } from "./places";

/** A year and its number of shows, as the name of a link to the year: "1978, 108 shows". */
export function yearShowsText(year: number, count: number): string {
  return `${year}, ${showsText(count)}`;
}

/** The line under the homepage's year bars: "712 shows in 28 years; each bar is the number of shows that year." */
export function yearBarsText(shows: number, years: number): string {
  return `${showsText(shows)} in ${years} ${years === 1 ? "year" : "years"}; each bar is the number of shows that year.`;
}

/** The count line of a list: "No song matches." or "12 songs.". */
export function matchCountText(total: number, one: string, many: string): string {
  return total === 0 ? `No ${one} matches.` : `${total} ${total === 1 ? one : many}.`;
}

/** The count beside an instant list's search box (HSA-443): "12 of 340 songs", "340 songs", "No song matches." */
export function shownCountText(shown: number, total: number, one: string, many: string): string {
  if (shown === 0) return `No ${one} matches.`;
  if (shown === total) return `${total} ${total === 1 ? one : many}`;
  return `${shown} of ${total} ${total === 1 ? one : many}`;
}

/** The button that closes a filter's sheet on a phone: "Show 34 of 504 songs", or that none matches. */
export function sheetCountText(shown: number, total: number, one: string, many: string): string {
  return shown === 0 ? `No ${one} matches` : `Show ${shownCountText(shown, total, one, many)}`;
}

/** The words of a pick list with no match, and of the button that clears a pick: "Clear Sung by". */
export const PICK_WORDS = { none: "No name matches.", clear: (label: string) => `Clear ${label}` } as const;

/** The words of an instant list's form with no JavaScript, where a select stands in for the heading buttons. */
export const INSTANT_SORT_WORDS = { sortBy: "Sort by", order: "Order", up: "Ascending", down: "Descending", submit: "Show", any: "Any" } as const;

/** The dates of a band membership in words, or "" when it has none: the line then shows the name alone. */
export function membershipText(date: DateParts): string {
  if (date.dateYear === null && date.dateEndYear === null && !date.dateAsWritten) return "";
  return publicDate(date).text;
}

/** The first and last show of a record in words: one date when they are the same. */
export function showSpanText(first: string, last: string): string {
  return first === last ? first : `${first} to ${last}`;
}

/** The years of a record's first and last show: "1977–1980", or one year. Null when no year is known. */
export function yearSpanText(first: number | null, last: number | null): string | null {
  if (first === null && last === null) return null;
  if (first === null || last === null || first === last) return String(first ?? last);
  return `${first}–${last}`;
}

/** The labels of the stat tiles of a place page and a band page. */
export const RECORD_FACT_LABELS = {
  shows: "Shows",
  years: "Years",
  yearsActive: "Years active",
  members: "Members",
} as const;

/** The labels of the key facts of a list page (HSA-670): Shows, a period, Songs and Places. Plural; `countLabel` makes "Show" under 1. */
export const LIST_FACT_LABELS = {
  shows: "Shows",
  setlists: "Setlists",
  recordings: "With a recording",
  years: "Years",
  songs: "Songs",
  venues: "Venues",
  towns: "Towns",
  countries: "Countries",
} as const;

/** The label under a counted figure: "Shows" under 34, "Show" under 1. The figure itself is the bare number (HSA-663). */
export function countLabel(label: string, count: number): string {
  if (count !== 1) return label;
  return /ies$/.test(label) ? label.replace(/ies$/, "y") : label.replace(/s$/, "");
}

/** The headings of a place page's table of shows, by column key. */
export const PLACE_SHOW_COLUMNS = {
  date: "Date",
  band: "Band",
  venue: "Venue",
} as const;
