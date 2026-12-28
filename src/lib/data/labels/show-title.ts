import { dateWithTime, headingDate, listDateText, placeLineText, placeText, publicCertaintyWords, publicDate, shortDate } from "@/lib/data/wording";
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
 * A show in the admin's bar (HSA-373), for any show, public or not: "1981-03-14 · Test Hall". The
 * same date and place name as `adminShowName`, for a line that says where a page came from.
 */
export function adminShowLine(show: Parameters<typeof shortDate>[0] & ShowPlaceChoice): string {
  return [shortDate(show), chosenPlaceName(show)].filter(Boolean).join(" · ");
}

/** What the show editor reads of a show's date and place: its place's names run oldest first. */
interface EditedShow {
  year: number | null;
  month: number | null;
  day: number | null;
  dateAsWritten: string | null;
  placeNameId: number | null;
  place: { names: Array<{ id: number; label: string }>; mainNameId: number | null } | null;
}

/** `adminShowLine` of a show as the show editor reads it: the name the show carries, else its place's main name. */
export function editedShowLine(show: EditedShow): string {
  const names = show.place?.names ?? [];
  const carried = show.placeNameId === null ? undefined : names.find((name) => name.id === show.placeNameId);
  return adminShowLine({
    dateYear: show.year,
    dateMonth: show.month,
    dateDay: show.day,
    dateAsWritten: show.dateAsWritten,
    placeNameId: show.placeNameId,
    placeName: carried ? { name: carried.label } : null,
    place: { mainNameId: show.place?.mainNameId ?? null, names: names.map((name) => ({ id: name.id, name: name.label })) },
  });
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
 * The title of a show's page with its date: "Robert Hunter at Fillmore, May 17, 1963 (Early)". The
 * label tells two shows of one day apart (item 225). The one text of the page title, the citation,
 * the structured data and the markdown copy.
 */
export function showPageTitle(show: { band: { name: string } | null; placeLine: readonly { name: string }[]; date: DateParts; timeParts: { label: string | null } }): string {
  return `${showTitle(show)}, ${dateWithTime(publicDate(show.date).text, show.timeParts.label)}`;
}

/**
 * A show in a line, for a list or a heading: "November 14, 1980, Test Radio (possible)". The date
 * is in words, then the name the show used for its place. The one text for a show that a line names.
 */
export function showDateLine(show: { date: DateParts; placeName: string | null; placeCertainty: PublicCertainty; timeText?: string | null }): string {
  const place = placeText(show.placeName, show.placeCertainty);
  const date = dateWithTime(publicDate(show.date).text, show.timeText);
  return place ? `${date}, ${place}` : date;
}

/**
 * A show in a few words, for a link that names its target (the previous and next show): the date
 * in the short form with the show's label, which tells two shows of one date apart, then the name the show used for its
 * place: "1983-12-17 (Late), Corte Madera". A partial date shows as far as it is known ("1978"); a
 * show with no public place is the date alone. A clock time never shows here (user, 2026-12-22). `date` and `place` are the two lines of the pill, each with its doubt.
 */
export function neighbourName(show: { date: DateParts; placeName: string | null; placeCertainty: PublicCertainty; timeText?: string | null }): {
  label: string;
  date: string;
  dateDoubt: string | null;
  place: string | null;
  placeDoubt: string | null;
} {
  const place = show.placeName;
  // The doubt is not in the words: the link draws it as the "?" mark.
  // One list style (`YYYY-MM-DD`), never the date as written; with no year, the words of `headingDate`.
  const date = dateWithTime(listDateText(show.date) ?? headingDate({ ...show.date, dateCertainty: "CONFIRMED" }), show.timeText);
  return {
    label: place ? `${date}, ${place}` : date,
    date,
    dateDoubt: publicCertaintyWords(show.date.dateCertainty),
    place,
    placeDoubt: place ? publicCertaintyWords(show.placeCertainty) : null,
  };
}
