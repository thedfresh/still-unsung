import { isoDateText } from "@/lib/data/wording/dates";
import { endKey, startKey } from "@/lib/order/date-range";

/**
 * A partial date: a year only, a year and month, or a full date (docs/CONVENTIONS.md, section
 * 4). A missing month or day stays missing: nothing here fills it with 1.
 */
export interface PartialDate {
  year: number | null;
  month: number | null;
  day: number | null;
}

export type PartialDateResult = { ok: true; date: PartialDate } | { ok: false; error: string };

/** Read three text fields. Empty is allowed for all three: the date is then not known. */
export function parsePartialDate(yearText: string, monthText: string, dayText: string): PartialDateResult {
  const part = (text: string, label: string, min: number, max: number): number | null | string => {
    const value = text.trim();
    if (value === "") return null;
    const number = Number(value);
    if (!/^\d+$/.test(value) || number < min || number > max) return `Enter ${label} as a whole number from ${min} to ${max}, or leave it empty.`;
    return number;
  };
  const year = part(yearText, "the year", 1, 9999);
  const month = part(monthText, "the month", 1, 12);
  const day = part(dayText, "the day", 1, 31);
  for (const value of [year, month, day]) if (typeof value === "string") return { ok: false, error: value };
  const [y, m, d] = [year as number | null, month as number | null, day as number | null];
  if (m !== null && y === null) return { ok: false, error: "Enter the year too, or clear the month and the day." };
  if (d !== null && m === null) return { ok: false, error: "Enter the month too, or clear the day." };
  if (y !== null && m !== null && d !== null) {
    const check = new Date(Date.UTC(2000, m - 1, d));
    check.setUTCFullYear(y);
    if (check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) return { ok: false, error: "That day does not exist in that month." };
  }
  return { ok: true, date: { year: y, month: m, day: d } };
}

/** A date and the optional end of its range, as a record's `date*` and `dateEnd*` fields keep them. */
export interface DateSpan {
  start: PartialDate;
  /** Null when the date is not a range. */
  end: PartialDate | null;
}

export type DateTextResult = { ok: true; span: DateSpan } | { ok: false; error: string };

const NO_DATE: PartialDate = { year: null, month: null, day: null };
const HOW_TO_TYPE = "Type the date as 1980-02-04, 1980-02 or 1980, or a range such as 1980-02-04 to 1980-02-06.";
const ISO = /^(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?$/;

function isoParts(text: string): PartialDateResult {
  const found = ISO.exec(text);
  return found ? parsePartialDate(found[1], found[2] ?? "", found[3] ?? "") : { ok: false, error: HOW_TO_TYPE };
}

/**
 * The end of a range. It is a date of its own, or, after a full start date, a short form that
 * keeps the start's year and month: `1978-07-20 to 22`, `1978-07-30 to 08-02`.
 */
function endParts(text: string, start: PartialDate): PartialDateResult {
  const short = /^(?:(\d{1,2})-)?(\d{1,2})$/.exec(text);
  if (!short) return isoParts(text);
  if (start.day === null) return { ok: false, error: "Give the end of the range in full, such as 1980-03 or 1981." };
  return parsePartialDate(String(start.year), short[1] ?? String(start.month), short[2]);
}

/**
 * Read the show editor's one date box (S8): `1980-02-04`, `1980-02`, `1980`, or a range
 * `1980-02-04 to 1980-02-06` (also `to 06`). Empty means the date is not known. The end of a
 * range must come after its start (`startKey` of the partial-date range rule).
 */
export function parseDateText(text: string): DateTextResult {
  const value = text.trim();
  if (value === "") return { ok: true, span: { start: NO_DATE, end: null } };
  const parts = value.split(/\s+to\s+/i);
  if (parts.length > 2) return { ok: false, error: HOW_TO_TYPE };
  const start = isoParts(parts[0]);
  if (!start.ok) return start;
  if (parts.length === 1) return { ok: true, span: { start: start.date, end: null } };
  const end = endParts(parts[1], start.date);
  if (!end.ok) return end;
  // The end must start after the whole start is over: "1980 to 1980-06" is no range.
  if ((startKey(end.date) ?? 0) <= (endKey(start.date) ?? 0)) return { ok: false, error: "The end of the range must come after its start. Give the end in full when it falls in another year." };
  return { ok: true, span: { start: start.date, end: end.date } };
}

/** A stored date and end as the date box shows them: `1980-02-04`, `1980-02 to 1980-03`, or empty. */
export function dateTextOf(span: DateSpan): string {
  const iso = (date: PartialDate) => isoDateText({ dateYear: date.year, dateMonth: date.month, dateDay: date.day });
  const start = iso(span.start);
  if (start === null) return "";
  const end = span.end ? iso(span.end) : null;
  return end === null ? start : `${start} to ${end}`;
}
