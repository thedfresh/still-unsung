import { placeLineText, placeText, publicDate, shortDate } from "@/lib/data/wording";
import type { DateParts } from "@/lib/data/wording";
import type { PublicCertainty } from "@/lib/data/public/show-types";
import { chosenPlaceName, type ShowPlaceChoice } from "./place-name";

/**
 * A show's name in the admin, for any show, public or not: "Show 1980-11-14, Test Radio". The date
 * as stored, then the name the show uses for its place (`chosenPlaceName`), when it has one.
 */
export function adminShowName(show: Parameters<typeof shortDate>[0] & ShowPlaceChoice): string {
  return `Show ${[shortDate(show), chosenPlaceName(show)].filter(Boolean).join(", ")}`;
}

/**
 * A show in a sentence of the admin, with its date, band and place (HSA-393): "the show of
 * 1980-11-14, Test Band, Test Radio". A part that is not known is left out. The show editor's
 * delete button, the save's refusal and the show list's line after a delete say it.
 */
export function showOfWords(show: Parameters<typeof shortDate>[0] & ShowPlaceChoice & { band: { name: string } | null }): string {
  return `the show of ${[shortDate(show), show.band?.name ?? null, chosenPlaceName(show)].filter(Boolean).join(", ")}`;
}

/** The performer of a show with no band recorded. */
const HUNTER = "Robert Hunter";

/**
 * The title of a show: "Robert Hunter at Lupo's Heartbreak Hotel, Providence, RI". Without a public
 * place it is the performer alone. A page adds the date after it, so the title never says it twice.
 */
export function showTitle(show: { band: { name: string } | null; placeLine: readonly { name: string }[] }): string {
  const performer = show.band?.name ?? HUNTER;
  const line = placeLineText(show.placeLine);
  return line ? `${performer} at ${line}` : performer;
}

/**
 * A show in a line, for a list or a heading: "November 14, 1980, Test Radio (probable)". The date
 * is in words, then the name the show used for its place. The one text for a show that a line names.
 */
export function showDateLine(show: { date: DateParts; placeName: string | null; placeCertainty: PublicCertainty }): string {
  const place = placeText(show.placeName, show.placeCertainty);
  const date = publicDate(show.date).text;
  return place ? `${date}, ${place}` : date;
}

/**
 * The event a show belonged to, as billed, with the year of the show (item 147): "Furthur Festival
 * 1997". A name that holds a year already stands alone. Null when the show has no event or no year.
 */
export function eventLabel(show: { eventName: string | null; dateYear: number | null }): string | null {
  if (!show.eventName) return null;
  if (show.dateYear === null || /\b\d{4}\b/.test(show.eventName)) return show.eventName;
  return `${show.eventName} ${show.dateYear}`;
}
