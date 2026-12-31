/** Dates and certainty in words. Pure functions: no database, no React. */
import type { DateRangeParts } from "@/lib/people/appearances";

/** The words for a certainty with every value kept, or null when the value is CONFIRMED. Admin callers use this. */
export function certaintyWords(value: string | null | undefined): string | null {
  switch (value) {
    case "PROBABLE":
      return "probable";
    case "POSSIBLE":
      return "possible";
    case "UNKNOWN":
      return "not known";
    default:
      return null;
  }
}

/** A short note such as "(probable)", or an empty string for a confirmed value. */
export function certaintyNote(value: string | null | undefined): string {
  const words = certaintyWords(value);
  return words ? ` (${words})` : "";
}

/**
 * The words for a certainty on a public page, or null for CONFIRMED and PROBABLE (HSA-411): a
 * probable value reads as a firm one, and only "possible" and "not known" are flagged. Every
 * public caller uses this, never `certaintyWords`.
 */
export function publicCertaintyWords(value: string | null | undefined): string | null {
  return value === "PROBABLE" ? null : certaintyWords(value);
}

/** A short public note such as "(possible)", or an empty string for a confirmed or probable value. */
export function publicCertaintyNote(value: string | null | undefined): string {
  const words = publicCertaintyWords(value);
  return words ? ` (${words})` : "";
}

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

/** The parts of a date that a show or a record keeps: a start, an optional end, as written and how sure it is. */
export interface DateParts extends DateRangeParts {
  dateAsWritten: string | null;
  dateCertainty: string;
}

type Parts = Pick<DateParts, "dateYear" | "dateMonth" | "dateDay">;

/** A partial date as `YYYY`, `YYYY-MM` or `YYYY-MM-DD`, as far as it is known. Null with no year. */
function isoOf(year: number | null, month: number | null, day: number | null): string | null {
  if (year === null) return null;
  if (month === null) return String(year);
  return day === null ? `${year}-${two(month)}` : `${year}-${two(month)}-${two(day)}`;
}

/** A partial date in words: "1980", "February 1980" or "February 4, 1980". Null with no year. */
export function dateWords(year: number | null, month: number | null, day: number | null): string | null {
  if (year === null) return null;
  if (month === null) return String(year);
  const name = MONTHS[month - 1] ?? String(month);
  return day === null ? `${name} ${year}` : `${name} ${day}, ${year}`;
}

/** A month and day with no year, in words: "May 12", "May" or "day 12". Null with neither. */
export function monthDayWords(month: number | null, day: number | null): string | null {
  if (month === null) return day === null ? null : `day ${day}`;
  const name = MONTHS[month - 1] ?? String(month);
  return day === null ? name : `${name} ${day}`;
}

type RangeParts = Pick<DateParts, "dateYear" | "dateMonth" | "dateDay" | "dateEndYear" | "dateEndMonth" | "dateEndDay">;

const monthName = (month: number): string => MONTHS[month - 1] ?? String(month);

/**
 * A range in words, each part said once (item 225): "May 17–19, 1963"; over two months "May 17 –
 * June 2, 1963"; over two years "December 30, 1962 – January 2, 1963". A range of months is
 * "May–July 1963", of years "1962–1963". Null when the date has no year or no end.
 */
export function rangeWords(date: RangeParts): string | null {
  const { dateYear: sy, dateMonth: sm, dateDay: sd, dateEndYear: ey, dateEndMonth: em, dateEndDay: ed } = date;
  if (sy === null || ey === null) return null;
  const start = dateWords(sy, sm, sd) ?? "";
  const apart = `${start} – ${dateWords(ey, em, ed) ?? ""}`;
  if (sy !== ey) return sm === null && em === null ? `${sy}–${ey}` : apart;
  // The same year, and one end has no month: the year alone says all that is known.
  if (sm === null || em === null) return String(sy);
  // A day at one end only: say both ends, so the day is not lost.
  if ((sd === null) !== (ed === null)) return apart;
  if (sd === null || ed === null) return sm === em ? start : `${monthName(sm)}–${monthName(em)} ${sy}`;
  if (sm === em) return sd === ed ? start : `${monthName(sm)} ${sd}–${ed}, ${sy}`;
  return `${monthName(sm)} ${sd} – ${monthName(em)} ${ed}, ${sy}`;
}

export interface PublicDate {
  /** The date as far as it is known, in words. Never a made-up month or day. */
  text: string;
  /** The ISO date as far as it is known (`1980`, `1980-11`, `1980-11-14`), for `<time>`. Null when no year is known. */
  iso: string | null;
}

/**
 * A show date for the public pages. A partial date says only what is known. A date that is not
 * confirmed does not give a precise ISO value: the doubt shows in words, and the ISO value stays
 * out (the SEO rule for uncertain dates).
 */
export function publicDate(date: DateParts): PublicDate {
  const start = dateWords(date.dateYear, date.dateMonth, date.dateDay);
  if (start === null) {
    return { text: date.dateAsWritten ? `${date.dateAsWritten} (date as written)` : "Date not known", iso: null };
  }
  const end = dateWords(date.dateEndYear, date.dateEndMonth, date.dateEndDay);
  // The date as written replaces the built date: "October–December 1974", not "October 1974".
  const built = writtenDate(date) ?? (end ? (rangeWords(date) ?? `${start} – ${end}`) : start);
  const text = `${built}${publicCertaintyNote(date.dateCertainty)}`;
  const confirmed = date.dateCertainty === "CONFIRMED";
  return { text, iso: confirmed && !end ? isoOf(date.dateYear, date.dateMonth, date.dateDay) : null };
}

/**
 * A show date inside a sentence (item 225), with its preposition and its doubt before it: "on May
 * 17, 1963", "in Summer 1963", "possibly in July 1961". A date with a known day takes "on", any
 * other "in". A date with no year has no preposition. The doubt is a word, never a bracket.
 */
export function dateInSentence(date: DateParts): string {
  const text = publicDateMark(date).text;
  if (date.dateYear === null) return text;
  const where = `${date.dateDay !== null || date.dateEndDay !== null ? "on" : "in"} ${text}`;
  const words = publicCertaintyWords(date.dateCertainty);
  if (words === null) return where;
  return words === "possible" ? `possibly ${where}` : `${where}, ${dateDoubt(date)}`;
}

/** A show date with its doubt apart from it: the words of the date, and the words of the doubt for a "?" mark (HSA-554). */
export interface PublicDateMark {
  /** The date in words with no doubt note, as `publicDate` builds it. */
  text: string;
  iso: string | null;
  /** The doubt in plain words ("possible date", `dateDoubt`), or null when the date is firm. */
  doubt: string | null;
}

/** `publicDate` with the doubt kept out of the text, for a page that shows the doubt as a "?" mark. */
export function publicDateMark(date: DateParts): PublicDateMark {
  const shown = publicDate(date);
  const note = publicCertaintyNote(date.dateCertainty);
  const text = note && shown.text.endsWith(note) ? shown.text.slice(0, -note.length) : shown.text;
  return { text, iso: shown.iso, doubt: dateDoubt(date) };
}

/**
 * The doubt of a show's date, for the "?" mark after it (user, 2026-12-23): "possible date", or
 * "date not known". Null when the date is firm. The words name the fact, because a mark after a
 * date can also say that the show may not have taken place. A date with no day has no doubt of
 * its own: "1961-07" already says that the day is not known.
 */
export function dateDoubt(date: Pick<DateParts, "dateCertainty">): string | null {
  const words = publicCertaintyWords(date.dateCertainty);
  if (!words) return null;
  return words === "possible" ? "possible date" : `date ${words}`;
}

/** The doubt of a show's place in words, for a list on the place's own page, which has no place line for a "?": "possible place" or "place not known". */
export function placeDoubt(certainty: string | null | undefined): string | null {
  const words = publicCertaintyWords(certainty);
  if (!words) return null;
  return words === "possible" ? "possible place" : `place ${words}`;
}

/**
 * A show date for a heading (round 3): the ISO form as far as it is known, with a range's end and
 * the doubt in words, as `publicDate` gives them: "1983-02-22", "1983-02 (possible)",
 * "1983-02-20 to 1983-02-22". With no year, the words of `publicDate`.
 */
export function headingDate(date: DateParts): string {
  const start = isoOf(date.dateYear, date.dateMonth, date.dateDay);
  if (start === null) return publicDate(date).text;
  const written = writtenDate(date);
  if (written) return `${written}${publicCertaintyNote(date.dateCertainty)}`;
  const end = isoOf(date.dateEndYear, date.dateEndMonth, date.dateEndDay);
  return `${end ? `${start} to ${end}` : start}${publicCertaintyNote(date.dateCertainty)}`;
}

/** The date as written, when the curator set it and the date has a year; else null. It replaces the built date on public pages. */
export function writtenDate(date: Pick<DateParts, "dateYear" | "dateAsWritten">): string | null {
  const written = date.dateAsWritten?.trim();
  return date.dateYear !== null && written ? written : null;
}

/**
 * A show's date in a grid or list (user, 2026-12-17): always the quotable `YYYY-MM-DD` form, as far
 * as it is known ("1978-07-22", "1974-10"), and a range's end after "to". Never the date as
 * written: that text is for the show page. Null with no year.
 */
export function listDateText(date: Parts & Pick<DateParts, "dateEndYear" | "dateEndMonth" | "dateEndDay">): string | null {
  const start = isoOf(date.dateYear, date.dateMonth, date.dateDay);
  if (start === null) return null;
  const end = isoOf(date.dateEndYear, date.dateEndMonth, date.dateEndDay);
  return end ? `${start} to ${end}` : start;
}

/** The date in the quotable `YYYY-MM-DD` form, as far as it is known. */
export function isoDateText(date: Parts): string | null {
  return isoOf(date.dateYear, date.dateMonth, date.dateDay);
}

/**
 * A date for the admin, in numbers with the doubt spelled out. A partial date says what is
 * missing, never a made-up month or day. A range shows its end. The date as the source wrote it
 * follows when it differs. Certainty follows when it is not CONFIRMED.
 */
export function dateInWords(row: DateParts): string {
  const start = isoOf(row.dateYear, row.dateMonth, row.dateDay);
  if (start === null) {
    const written = row.dateAsWritten ? `as written: "${row.dateAsWritten}"` : "date not known";
    return `${written}${certaintyNote(row.dateCertainty)}`;
  }
  const parts = [start];
  const end = isoOf(row.dateEndYear, row.dateEndMonth, row.dateEndDay);
  if (end !== null) parts[0] = `${start} to ${end}`;
  if (row.dateMonth === null) parts.push("month and day not known");
  else if (row.dateDay === null) parts.push("day not known");
  if (row.dateAsWritten && row.dateAsWritten !== start) parts.push(`as written: "${row.dateAsWritten}"`);
  const [first, ...rest] = parts;
  return `${first}${rest.length ? ` (${rest.join("; ")})` : ""}${certaintyNote(row.dateCertainty)}`;
}

/**
 * A stored `@db.Date` value as a plain `YYYY-MM-DD` date. The value is a Date, or the ISO string
 * that a stored change keeps (`2026-12-05T00:00:00.000Z`). Null when it is not a date.
 */
export function storedDateText(value: unknown): string | null {
  const date = value instanceof Date ? value : typeof value === "string" ? new Date(value) : null;
  if (date === null || Number.isNaN(date.getTime())) return null;
  return isoOf(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}


/** The title and screen-reader text of the "?" mark beside a doubtful fact: the doubt, first letter capital. */
export function doubtMarkWords(doubt: string): string {
  return `${doubt.charAt(0).toUpperCase()}${doubt.slice(1)}`;
}

/** A date for a one-line label: the ISO date as far as it is known, or "date not known". */
export function shortDate(row: Parts & { dateAsWritten: string | null }): string {
  return isoOf(row.dateYear, row.dateMonth, row.dateDay) ?? row.dateAsWritten ?? "date not known";
}
