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

/** The dates of a band membership in words, or "dates not known". */
export function membershipText(date: DateParts): string {
  if (date.dateYear === null && date.dateEndYear === null && !date.dateAsWritten) return "dates not known";
  return publicDate(date).text;
}

/** The first and last show of a record in words: one date when they are the same. */
export function showSpanText(first: string, last: string): string {
  return first === last ? first : `${first} to ${last}`;
}
