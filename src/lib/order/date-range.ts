/**
 * The one partial-date range rule (HSA-270): is a partial date inside a range of partial dates?
 * A date may have a year only, a year and month, or a full date. A partial date covers a span: a
 * missing month or day runs from the start to the end of its year or month. Two questions use it:
 *
 * - `liesWithin`: the whole known date lies inside the range (a year page, a period address, the
 *   show list's date filter). A show dated "1978" is in 1978, not in May 1978.
 * - `mayOverlap`: some of the date's span falls inside the range (a band membership's dates). A
 *   member from May 1978 may have played a show dated "1978"; an open end runs on.
 *
 * Raw SQL uses the same keys (`withinDatesSql`, `src/lib/data/order/sql.ts`). Pure: no database.
 */

/** A partial date by its parts. Any part may be unknown; a day needs a month, a month needs a year. */
export interface PartialDateParts {
  year: number | null;
  month: number | null;
  day: number | null;
}

/** The fill for a missing part: below every real month and day at the start, above at the end. */
const START_FILL = 0;
const END_FILL = 99;

function key(date: PartialDateParts, fill: number): number | null {
  if (date.year === null) return null;
  return date.year * 10000 + (date.month ?? fill) * 100 + (date.day ?? fill);
}

/** The first day a partial date may be, as one number (19780500 for May 1978). Null with no year. */
export function startKey(date: PartialDateParts): number | null {
  return key(date, START_FILL);
}

/** The last day a partial date may be, as one number (19780599 for May 1978). Null with no year. */
export function endKey(date: PartialDateParts): number | null {
  return key(date, END_FILL);
}

/** The start parts of a record's date fields (a show, a lineup entry). */
export function datePartsOf(row: { dateYear: number | null; dateMonth: number | null; dateDay: number | null }): PartialDateParts {
  return { year: row.dateYear, month: row.dateMonth, day: row.dateDay };
}

/** The end parts of a record's date fields: the end of a range, such as a membership. */
export function endDatePartsOf(row: { dateEndYear: number | null; dateEndMonth: number | null; dateEndDay: number | null }): PartialDateParts {
  return { year: row.dateEndYear, month: row.dateEndMonth, day: row.dateEndDay };
}

/**
 * True when the whole known date lies inside the range from `from` to `to` (each end included,
 * with its own span). A date with no year lies in no range.
 */
export function liesWithin(date: PartialDateParts, from: PartialDateParts, to: PartialDateParts): boolean {
  const start = startKey(date);
  const end = endKey(date);
  const low = startKey(from);
  const high = endKey(to);
  if (start === null || end === null || low === null || high === null) return false;
  return start >= low && end <= high;
}

/**
 * True when some of the date's span may fall inside the range. An end with no year is open: the
 * range runs on that way. A date with no year may fall anywhere, so it overlaps every range.
 */
export function mayOverlap(date: PartialDateParts, from: PartialDateParts, to: PartialDateParts): boolean {
  const start = startKey(date);
  const end = endKey(date);
  if (start === null || end === null) return true;
  const low = startKey(from) ?? -Infinity;
  const high = endKey(to) ?? Infinity;
  return start <= high && end >= low;
}

/** True when the record's month and day are exactly this month and day, in any year (the "on this day" list). */
export function fallsOnDay(row: { dateMonth: number | null; dateDay: number | null }, month: number, day: number): boolean {
  return row.dateMonth === month && row.dateDay === day;
}

/**
 * The one rule for a record's own date range (`date*` to `dateEnd*`; save rule 25, HSA-338): the
 * end starts after the whole start is over. "1980-02-04 to 1980-02-06" and "1980 to 1981" are
 * ranges; "1980-02-06 to 1980-02-04", the one-day "1980-02-04 to 1980-02-04" and "1980 to
 * 1980-06" are not. One exception (HSA-343, the user 2026-12-04): a start and end that are the
 * same month, or the same year, with no day, are a range inside that month or year, "May 1977 to
 * May 1977" (a membership kept to the month). True when either side has no year: an end with no
 * year is no end. The show editor's date box and the save ask this; the other record editors
 * leave it to the save.
 */
export function endFollowsStart(start: PartialDateParts, end: PartialDateParts): boolean {
  const first = startKey(end);
  const last = endKey(start);
  return first === null || last === null || first > last || sameSpan(start, end);
}

/** True when two partial dates with no day are the same month, or the same year. */
function sameSpan(a: PartialDateParts, b: PartialDateParts): boolean {
  return a.day === null && b.day === null && a.year === b.year && a.month === b.month;
}

/** True when the range from `from` to `to` is empty: it ends before it starts. */
export function endsBeforeStart(from: PartialDateParts, to: PartialDateParts): boolean {
  const low = startKey(from);
  const high = endKey(to);
  return low !== null && high !== null && low > high;
}
