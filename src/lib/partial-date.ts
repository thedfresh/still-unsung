import { isoDateText, publicDate } from "@/lib/data/wording/dates";
import { partialDateProblem, partWords } from "@/lib/dates/validity";
import { endFollowsStart } from "@/lib/order/date-range";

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
  const texts = { year: yearText.trim(), month: monthText.trim(), day: dayText.trim() };
  for (const part of ["year", "month", "day"] as const) {
    if (texts[part] !== "" && !/^\d+$/.test(texts[part])) return { ok: false, error: partWords(part) };
  }
  const number = (text: string) => (text === "" ? null : Number(text));
  const date = { year: number(texts.year), month: number(texts.month), day: number(texts.day) };
  // The save holds the same check (rule 26): one function decides for both.
  const problem = partialDateProblem(date);
  return problem === null ? { ok: true, date } : { ok: false, error: problem };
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
  // The end boxes write all three places, empty ones too: `1980--`, `-08-02`, `--22` (HSA-553).
  const boxes = /^(\d*)-(\d*)-(\d*)$/.exec(text);
  if (boxes && boxes[1] !== "") return parsePartialDate(boxes[1], boxes[2], boxes[3]);
  if (boxes) return boxes[2] === "" && boxes[3] === "" ? { ok: false, error: HOW_TO_TYPE } : endParts(boxes[2] === "" ? boxes[3] : `${boxes[2]}-${boxes[3]}`, start);
  const short = /^(?:(\d{1,2})-)?(\d{1,2})$/.exec(text);
  if (!short) return isoParts(text);
  if (start.day === null) return { ok: false, error: "Give the end of the range in full, such as 1980-03 or 1981." };
  return parsePartialDate(String(start.year), short[1] ?? String(start.month), short[2]);
}

/**
 * Read the show editor's one date box (S8): `1980-02-04`, `1980-02`, `1980`, or a range
 * `1980-02-04 to 1980-02-06` (also `to 06`). Empty means the date is not known. The end of a
 * range must start after the whole start is over (`endFollowsStart`, the rule the save holds).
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
  if (!endFollowsStart(start.date, end.date)) return { ok: false, error: "The end of the range must come after its start. Give the end in full when it falls in another year." };
  return { ok: true, span: { start: start.date, end: end.date } };
}

/** The end of a range as three typed parts, each as typed. */
export interface EndParts {
  year: string;
  month: string;
  day: string;
}

const RANGE_TO = /\s+to\s+/i;

/**
 * The date box's text as the show editor's fields show it (HSA-553): the start in the Date box,
 * the end of a range in the End year, month and day boxes. A short end typed in the box
 * (`to 22`, `to 08-02`) has no year.
 */
export function splitDateText(text: string): { start: string; end: EndParts } {
  const [start, ...rest] = text.split(RANGE_TO);
  const tail = rest.join(" to ").trim();
  if (tail === "") return { start, end: { year: "", month: "", day: "" } };
  const parts = tail.split("-");
  if (parts.length >= 3) return { start, end: { year: parts[0], month: parts[1], day: parts.slice(2).join("-") } };
  const fullYear = /^\d{4}$/.test(parts[0]);
  if (parts.length === 2) return { start, end: fullYear ? { year: parts[0], month: parts[1], day: "" } : { year: "", month: parts[0], day: parts[1] } };
  return { start, end: fullYear ? { year: parts[0], month: "", day: "" } : { year: "", month: "", day: parts[0] } };
}

/**
 * The date box's text from the start and the three end parts: `start to year-month-day`, or the
 * start alone when the end is empty. The end keeps all three places (`1980--`), so each part reads
 * back into its own box while it is typed; `parseDateText` reads that form.
 */
export function joinDateText(start: string, end: EndParts): string {
  const parts = [end.year.trim(), end.month.trim(), end.day.trim()];
  return parts.every((part) => part === "") ? start : `${start} to ${parts.join("-")}`;
}

/** A stored date and end as the date box shows them: `1980-02-04`, `1980-02 to 1980-03`, or empty. */
export function dateTextOf(span: DateSpan): string {
  const iso = (date: PartialDate) => isoDateText({ dateYear: date.year, dateMonth: date.month, dateDay: date.day });
  const start = iso(span.start);
  if (start === null) return "";
  const end = span.end ? iso(span.end) : null;
  return end === null ? start : `${start} to ${end}`;
}

/** A date span as a record's six stored date columns (`date*`, `dateEnd*`), the shared shape. */
export const spanColumns = (span: DateSpan) => ({
  dateYear: span.start.year,
  dateMonth: span.start.month,
  dateDay: span.start.day,
  dateEndYear: span.end?.year ?? null,
  dateEndMonth: span.end?.month ?? null,
  dateEndDay: span.end?.day ?? null,
});

/** One date box with its "as written" text and how sure: the show's date, a mention's date (HSA-358). */
export interface DateBox {
  /** `1980-02-04`, `1980-02`, `1980` or a range (`parseDateText`); empty when not known. */
  date: string;
  dateAsWritten: string;
  dateCertainty: string;
}

/** How a date box will read on a page (`publicDate`), or what is wrong with it. */
export function dateBoxPreview(box: DateBox): { text: string } | { error: string } {
  const parsed = parseDateText(box.date);
  if (!parsed.ok) return { error: parsed.error };
  const asWritten = box.dateAsWritten.trim();
  return { text: publicDate({ ...spanColumns(parsed.span), dateAsWritten: asWritten === "" ? null : asWritten, dateCertainty: box.dateCertainty }).text };
}

/** A record's six stored date columns as a span: the inverse of `spanColumns`. */
export const spanOfColumns = (row: ReturnType<typeof spanColumns>): DateSpan => ({
  start: { year: row.dateYear, month: row.dateMonth, day: row.dateDay },
  end: row.dateEndYear === null ? null : { year: row.dateEndYear, month: row.dateEndMonth, day: row.dateEndDay },
});
