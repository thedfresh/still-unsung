/**
 * The one check that a stored date can be (HSA-344): each part in its range, a day only with a
 * month, a month only with a year, a real calendar day, an end only with a start, and an order on
 * the date from 1. The editors' date boxes (`parsePartialDate`, the show editor's order box) and
 * save rule 26 call it, so the admin and the MCP tools get the same answer. Whether a range's end
 * comes after its start is rule 25 (`endFollowsStart`). Pure, with no imports: the save rules run
 * under plain Node too, for the import.
 */

/** A partial date by its parts. */
export interface DateParts {
  year: number | null;
  month: number | null;
  day: number | null;
}

type Part = keyof DateParts;

/** The range of each part, and its name in the words. */
const LIMITS: Record<Part, { label: string; min: number; max: number }> = {
  year: { label: "the year", min: 1, max: 9999 },
  month: { label: "the month", min: 1, max: 12 },
  day: { label: "the day", min: 1, max: 31 },
};

/** What to type in a part's box: also the words for a part out of its range. */
export function partWords(part: Part): string {
  const { label, min, max } = LIMITS[part];
  return `Enter ${label} as a whole number from ${min} to ${max}, or leave it empty.`;
}

const inRange = (value: number, part: Part) => Number.isInteger(value) && value >= LIMITS[part].min && value <= LIMITS[part].max;

/** True when the day exists in that month of that year: no 30 February, a 29 February only in a leap year. */
function isCalendarDay(year: number, month: number, day: number): boolean {
  const check = new Date(Date.UTC(2000, month - 1, day));
  check.setUTCFullYear(year);
  return check.getUTCMonth() === month - 1 && check.getUTCDate() === day;
}

/** Null when the parts make a date that can be (all empty is a date not known); else what is wrong, in words. */
export function partialDateProblem(date: DateParts): string | null {
  for (const part of ["year", "month", "day"] as const) {
    const value = date[part];
    if (value !== null && !inRange(value, part)) return partWords(part);
  }
  if (date.month !== null && date.year === null) return "Enter the year too, or clear the month and the day.";
  if (date.day !== null && date.month === null) return "Enter the month too, or clear the day.";
  if (date.year !== null && date.month !== null && date.day !== null && !isCalendarDay(date.year, date.month, date.day)) {
    return "That day does not exist in that month.";
  }
  return null;
}

/** What is wrong with a date and the end of its range, and which side it is on. */
export interface DateSpanProblem {
  side: "start" | "end";
  words: string;
}

const isEmpty = (date: DateParts) => date.year === null && date.month === null && date.day === null;

/** Null when a record's date and the end of its range can be: each a real date, and an end only with a start. */
export function dateSpanProblem(start: DateParts, end: DateParts): DateSpanProblem | null {
  const first = partialDateProblem(start);
  if (first !== null) return { side: "start", words: first };
  if (isEmpty(end)) return null;
  if (start.year === null) return { side: "end", words: "An end needs a start: give the start date too, or clear the end." };
  const last = partialDateProblem(end);
  return last === null ? null : { side: "end", words: last };
}

/** The highest order on a date the box takes. */
const ORDER_MAX = 9999;

/** Null when a show's order on the date can be (none, or a whole number from 1); else what is wrong, in words. */
export function orderOnDateProblem(order: number | null): string | null {
  if (order === null || (Number.isInteger(order) && order >= 1 && order <= ORDER_MAX)) return null;
  return "Give the order on the date as a whole number from 1, or leave it empty.";
}
