import type { DateRangeParts } from "@/lib/people/appearances";

/**
 * The text a recording search reads (HSA-454): the date of a show, as `1978`, `1978-05` or
 * `1978-05-23`. Pure: no database, no React.
 */

export interface RecordingChoice {
  id: number;
  label: string;
}

export interface ShowDateQuery {
  year: number;
  month?: number;
  day?: number;
}

/** The date in the typed text, or null when the text is not a year, a month or a day. */
export function showDateQuery(text: string): ShowDateQuery | null {
  const match = /^(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?$/.exec(text.trim());
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), match[2] ? Number(match[2]) : undefined, match[3] ? Number(match[3]) : undefined];
  if ((month !== undefined && (month < 1 || month > 12)) || (day !== undefined && (day < 1 || day > 31))) return null;
  return { year, ...(month === undefined ? {} : { month }), ...(day === undefined ? {} : { day }) };
}

/** The word that finds the recordings of shows with no stored year. */
export const UNDATED_WORD = "undated";

/** True when the text asks for the shows with no stored year. */
export const isUndatedQuery = (text: string): boolean => text.trim().toLowerCase() === UNDATED_WORD;

/** The most recordings one search returns. When a search returns this many, there may be more. */
export const RECORDING_LIMIT = 15;

const dayNumber = (year: number, month: number, day: number) => year * 10000 + month * 100 + day;

/**
 * True when the show's whole extent holds some day of the typed date. A missing part of the
 * show's date stands for every value it could have: a show of 1978 is on every day of 1978, and
 * a show of 1978-05-23 to 1978-05-25 is on each of the three days. A show with no year is on none.
 */
export function showIsOnDate(show: DateRangeParts, query: ShowDateQuery): boolean {
  if (show.dateYear === null) return false;
  const start = dayNumber(show.dateYear, show.dateMonth ?? 1, show.dateDay ?? 1);
  const hasEnd = show.dateEndYear !== null || show.dateEndMonth !== null || show.dateEndDay !== null;
  const endYear = show.dateEndYear ?? show.dateYear;
  const end = hasEnd
    ? dayNumber(endYear, show.dateEndMonth ?? (show.dateEndYear === null ? (show.dateMonth ?? 12) : 12), show.dateEndDay ?? 31)
    : dayNumber(show.dateYear, show.dateMonth ?? 12, show.dateDay ?? 31);
  return start <= dayNumber(query.year, query.month ?? 12, query.day ?? 31) && end >= dayNumber(query.year, query.month ?? 1, query.day ?? 1);
}

/**
 * 0 when the show's date is known at least as finely as the typed date, 1 when it is vaguer.
 * A search for a day lists the shows of that day before the shows of only its month or year,
 * so the limit never hides them.
 */
export function dateMatchRank(show: Pick<DateRangeParts, "dateMonth" | "dateDay">, query: ShowDateQuery): number {
  if (query.day !== undefined && show.dateDay === null) return 1;
  if (query.month !== undefined && show.dateMonth === null) return 1;
  return 0;
}
