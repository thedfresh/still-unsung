/**
 * Year, month, date and range addresses (D1, HSA-251): `/1978`, `/1978-05`, `/1978-05-13` and a
 * range `/1978--1980` or `/1978-05--1978-08`. The range uses "--", the ISO 8601 form of a time
 * interval that is safe in a path. Pure: no database, no React.
 *
 * A show matches a period when its whole known date lies inside it (`liesWithin`,
 * `src/lib/order/date-range.ts`). A show dated only "1978" is in `/1978`, but not in `/1978-05`:
 * the archive does not know its month.
 */
import { endsBeforeStart } from "@/lib/order/date-range";
import { dateWords } from "@/lib/data/wording";

/** One end of a period: a year, a year and month, or a full date. */
export interface DateBound {
  year: number;
  month: number | null;
  day: number | null;
}

export interface Period {
  from: DateBound;
  to: DateBound;
}

const BOUND = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;

/** The first and the last year an address may name. */
const FIRST_YEAR = 1000;
const LAST_YEAR = 2999;

function daysIn(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** "1978", "1978-05" or "1978-05-13" as a bound. Null for any other text or an impossible date. */
export function parseBound(text: string): DateBound | null {
  const match = BOUND.exec(text);
  if (!match) return null;
  const year = Number(match[1]);
  const month = match[2] === undefined ? null : Number(match[2]);
  const day = match[3] === undefined ? null : Number(match[3]);
  if (year < FIRST_YEAR || year > LAST_YEAR) return null;
  if (month !== null && (month < 1 || month > 12)) return null;
  if (day !== null && (month === null || day < 1 || day > daysIn(year, month))) return null;
  return { year, month, day };
}

const two = (n: number) => String(n).padStart(2, "0");

/** A bound as address text: "1978", "1978-05" or "1978-05-13". */
export function boundText(bound: DateBound): string {
  if (bound.month === null) return String(bound.year);
  return bound.day === null ? `${bound.year}-${two(bound.month)}` : `${bound.year}-${two(bound.month)}-${two(bound.day)}`;
}

function sameBound(a: DateBound, b: DateBound): boolean {
  return a.year === b.year && a.month === b.month && a.day === b.day;
}

/** True when the period is one year, one month or one date, not a range. */
export function isSingle(period: Period): boolean {
  return sameBound(period.from, period.to);
}

/**
 * A period from address text: one bound, or two bounds joined by "--". Null for any other text,
 * an impossible date, or a range that ends before it starts.
 */
export function parsePeriod(text: string): Period | null {
  const parts = text.split("--");
  if (parts.length > 2) return null;
  const from = parseBound(parts[0] ?? "");
  const to = parts.length === 2 ? parseBound(parts[1] ?? "") : from;
  if (!from || !to) return null;
  if (endsBeforeStart(from, to)) return null;
  return { from, to };
}

/** The address text of a period: "1978" for one bound, "1978--1980" for a range. */
export function periodText(period: Period): string {
  return isSingle(period) ? boundText(period.from) : `${boundText(period.from)}--${boundText(period.to)}`;
}

/**
 * The address of a year, month or day page: `/shows/1978`, `/shows/1978-05`, `/shows/1978-05-13`.
 * A range has no page of its own: the show list's date filter holds it.
 */
export function periodPath(period: Period): string {
  return `/shows/${periodText(period)}`;
}

/** A period in words: "1978", "May 1978", "May 13, 1978", "1978 to 1980". */
export function periodWords(period: Period): string {
  const words = (bound: DateBound) => dateWords(bound.year, bound.month, bound.day) ?? boundText(bound);
  return isSingle(period) ? words(period.from) : `${words(period.from)} to ${words(period.to)}`;
}

/** The period one step before or after a single year, month or date. Null for a range. */
export function stepPeriod(period: Period, step: 1 | -1): Period | null {
  if (!isSingle(period)) return null;
  const { year, month, day } = period.from;
  let bound: DateBound;
  if (month === null) {
    bound = { year: year + step, month: null, day: null };
  } else if (day === null) {
    const index = year * 12 + (month - 1) + step;
    bound = { year: Math.floor(index / 12), month: (index % 12) + 1, day: null };
  } else {
    const next = new Date(Date.UTC(year, month - 1, day + step));
    bound = { year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: next.getUTCDate() };
  }
  return bound.year < FIRST_YEAR || bound.year > LAST_YEAR ? null : { from: bound, to: bound };
}

/**
 * The periods before and after a year, month or day page, for the ‹ › of its Years pill (HSA-594).
 * A year steps to the nearest year with shows (`years`, earliest first); a month or a day steps
 * one month or one day (`stepPeriod`).
 */
export function periodSteps(period: Period, years: readonly number[]): { before: Period | null; after: Period | null } {
  if (period.from.month !== null || !isSingle(period)) return { before: stepPeriod(period, -1), after: stepPeriod(period, 1) };
  const year = period.from.year;
  const before = years.filter((one) => one < year).at(-1);
  const after = years.find((one) => one > year);
  return { before: before === undefined ? null : yearPeriod(before), after: after === undefined ? null : yearPeriod(after) };
}

/** The period of a whole year. */
export function yearPeriod(year: number): Period {
  const bound = { year, month: null, day: null };
  return { from: bound, to: bound };
}

/** The period of one month of a year. */
export function monthPeriod(year: number, month: number): Period {
  const bound = { year, month, day: null };
  return { from: bound, to: bound };
}

/**
 * Every top-level path the old site and the new site use (parity list, D1). A period address
 * must never take one of them; `period.test.ts` checks it, with the folders in `src/app`.
 */
export const KNOWN_TOP_LEVEL_PATHS = [
  "about",
  "band",
  "blog",
  "credits",
  "design",
  "event",
  "guides",
  "hunter",
  "musician",
  "published-works",
  "song",
  "venue",
  "shows",
  "search",
  "beta",
  "rss.xml",
  "admin",
  "api",
  "images",
  "sitemap.xml",
  "robots.txt",
  "favicon.ico",
] as const;
