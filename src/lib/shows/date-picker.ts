/**
 * The Dates picker of the pill row (HSA-672; plan log, 2026-12-30, "Dates"): a grid of the years
 * with shows, by decade, for one year or a range, and a box for a typed date. Pure: no database, no
 * React. The picker writes the same filter, and so the same address, as a date address
 * (`listFilterHref`): `/shows/1978`, `/shows/1977-1979`, `/shows/1978-04`, `/shows/1978-05-08`,
 * `/shows?on=05-08`.
 */
import { parseDate, parseDayOfYear } from "@/lib/data/search/dates";
import { parseBound, parsePeriod, yearPeriod, yearsPeriod, type Period } from "./period";
import type { DateFilter } from "./show-filters";

/** One row of the grid: a decade's label ("1970s") and its years with shows, earliest first. */
export interface DecadeRow {
  label: string;
  years: number[];
}

/** The grid's rows: each decade that has a year with shows, earliest first. A year with no show is not in the grid, so it cannot be picked. */
export function decadeRows(years: readonly number[]): DecadeRow[] {
  const rows = new Map<number, number[]>();
  for (const year of [...new Set(years)].sort((a, b) => a - b)) {
    const decade = Math.floor(year / 10) * 10;
    rows.set(decade, [...(rows.get(decade) ?? []), year]);
  }
  return [...rows].map(([decade, list]) => ({ label: `${decade}s`, years: list }));
}

/**
 * The dates after a click on a year of the grid: one year, or two years for a range. With one
 * whole year chosen, another year makes the range between them, and the same year again clears the
 * dates. Any other dates (none, a range, a month, a day) start again with the year clicked.
 */
export function pickYear(dates: Period | null, year: number): Period | null {
  const one = dates && dates.from.month === null && dates.to.month === null && dates.from.year === dates.to.year ? dates.from.year : null;
  if (one === null) return yearPeriod(year);
  if (one === year) return null;
  return yearsPeriod(Math.min(one, year), Math.max(one, year));
}

/**
 * How a year of the grid shows the dates: "end" for a year that starts or ends a span of whole years,
 * "inside" for a year between them or a year that holds a month or a day, else null.
 */
export function yearMark(dates: Period | null, year: number): "end" | "inside" | null {
  if (!dates || year < dates.from.year || year > dates.to.year) return null;
  const whole = dates.from.month === null && dates.to.month === null;
  return whole && (year === dates.from.year || year === dates.to.year) ? "end" : "inside";
}

/** Two years typed as a range: "1977-1979", "1977–1979", "1977 to 1979". */
const TYPED_YEARS = /^(\d{4})\s*(?:-|–|—|to)\s*(\d{4})$/i;

/**
 * The dates of a typed text (HSA-672): a year ("1978"), two years ("1977 to 1979"), a month
 * ("April 1978", "1978-04"), a day ("May 8, 1978", "5/8/78"), a day of any year ("May 8"), or a
 * range as the addresses write it ("1978-05--1978-08"). The words follow the site search's date
 * rule (`parseDate`). Null for any other text.
 */
export function readTypedDates(text: string): DateFilter | null {
  const typed = text.trim().replace(/\s+/g, " ");
  if (typed === "") return null;
  const years = TYPED_YEARS.exec(typed);
  if (years) {
    const [from, to] = [Number(years[1]), Number(years[2])].sort((a, b) => a - b);
    return parseBound(String(from)) && parseBound(String(to)) ? { dates: yearsPeriod(from, to), on: null } : null;
  }
  const on = parseDayOfYear(typed);
  if (on) return { dates: null, on };
  const bound = parseDate(typed);
  if (bound) return { dates: { from: bound, to: bound }, on: null };
  const period = parsePeriod(typed);
  return period ? { dates: period, on: null } : null;
}

/** The year to offer when a typed month or day has no show: its own year, when that has one. Null for a year, a range and a day of any year. */
export function yearInstead({ dates, on }: DateFilter, years: readonly number[]): number | null {
  if (on || !dates || dates.from.year !== dates.to.year) return null;
  return years.includes(dates.from.year) ? dates.from.year : null;
}

/** What the box says when it cannot read the text. */
export const TYPED_DATE_HELP = "Type a year, a month or a day: 1978, April 1978, May 8.";
