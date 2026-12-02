/** Plain words for the public show page. Pure functions: no database, no React. */
import type { PublicCertainty, PublicDateParts, PublicShow } from "@/lib/data/public/show-types";
import { certaintyNote } from "@/lib/shows/review-words";
import { countSongs, type SongCount } from "@/lib/shows/numbering";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const two = (n: number) => String(n).padStart(2, "0");

function iso(year: number | null, month: number | null, day: number | null): string | null {
  if (year === null) return null;
  if (month === null) return String(year);
  return day === null ? `${year}-${two(month)}` : `${year}-${two(month)}-${two(day)}`;
}

/** A partial date in words: "1980", "February 1980" or "February 4, 1980". Null with no year. */
export function dateWords(year: number | null, month: number | null, day: number | null): string | null {
  return words(year, month, day);
}

function words(year: number | null, month: number | null, day: number | null): string | null {
  if (year === null) return null;
  if (month === null) return String(year);
  const name = MONTHS[month - 1] ?? String(month);
  return day === null ? `${name} ${year}` : `${name} ${day}, ${year}`;
}

export interface PublicDate {
  /** The date as far as it is known, in words. Never a made-up month or day. */
  text: string;
  /** The ISO date as far as it is known (`1980`, `1980-11`, `1980-11-14`), for `<time>`. Null when no year is known. */
  iso: string | null;
}

/**
 * A show date. A partial date says only what is known. A date that is not confirmed does not
 * give a precise ISO value: the doubt shows in words, and the ISO value stays out (the SEO rule
 * for uncertain dates).
 */
export function publicDate(date: PublicDateParts): PublicDate {
  const start = words(date.dateYear, date.dateMonth, date.dateDay);
  if (start === null) {
    return { text: date.dateAsWritten ? `${date.dateAsWritten} (date as written)` : "Date not known", iso: null };
  }
  const end = words(date.dateEndYear, date.dateEndMonth, date.dateEndDay);
  const text = `${end ? `${start} to ${end}` : start}${certaintyNote(date.dateCertainty)}`;
  const confirmed = date.dateCertainty === "CONFIRMED";
  return { text, iso: confirmed && !end ? iso(date.dateYear, date.dateMonth, date.dateDay) : null };
}

/**
 * The show's time label after its date, " (Early)", so two shows on one date are told apart in a
 * line. Empty when the show has none.
 */
export function timeLabelText(label: string | null | undefined): string {
  return label ? ` (${label})` : "";
}

/** The date in the quotable `YYYY-MM-DD` form, as far as it is known. */
export function isoDateText(date: PublicDateParts): string | null {
  return iso(date.dateYear, date.dateMonth, date.dateDay);
}

/** The place and its certainty: "Fillmore West (probable)". */
export function placeText(name: string | null, certainty: PublicCertainty): string | null {
  return name ? `${name}${certaintyNote(certainty)}` : null;
}

/** The name of the show for a title or a heading: "November 14, 1980, Test Radio". */
export function showHeading(show: Pick<PublicShow, "date" | "placeName">): string {
  const date = publicDate(show.date).text;
  return show.placeName ? `${date}, ${show.placeName}` : date;
}

/**
 * The summary paragraph at the top of the page: one or two plain sentences, built from the data,
 * never by a model. It says "in this archive", a true and bounded claim (SEO rules, section 7).
 */
export function showSummary(show: PublicShow): string {
  const performer = show.band?.name ?? "Robert Hunter";
  const when = publicDate(show.date);
  const where = show.placeName ? ` at ${show.placeName}` : "";
  const first = `The archive records a show by ${performer}${where}${show.date.dateYear === null ? "" : ` on ${when.text}`}`;
  const count = countWords(countSongs(show.sets));
  const setlist = show.sets.length === 0 ? `${first}. The archive holds no setlist for it yet.` : count ? `${first}: ${count}.` : `${first}.`;
  const n = show.recordings.length;
  return n > 0 ? `${setlist} The archive lists ${n} ${n === 1 ? "recording" : "recordings"} of it.` : setlist;
}

/** "a, b and c". */
function joinWords(parts: string[]): string {
  return parts.length <= 1 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/**
 * The count in words, by the counting rules: "23 songs and a fragment of Heart Of Glass". More
 * than three fragments are given as a number. Empty when the setlist has no song and no fragment.
 */
export function countWords(count: SongCount): string {
  const parts: string[] = [];
  if (count.songs > 0) parts.push(`${count.songs} ${count.songs === 1 ? "song" : "songs"}`);
  if (count.fragments.length > 3) {
    parts.push(`${count.fragments.length} fragments`);
  } else {
    for (const fragment of count.fragments) {
      parts.push(fragment.aborted ? `an aborted ${fragment.title ?? "song"}` : `a fragment of ${fragment.title ?? "a song"}`);
    }
  }
  return joinWords(parts);
}
