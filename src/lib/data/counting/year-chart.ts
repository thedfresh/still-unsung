import { BAND_GROUPS, type BandGroup } from "@/lib/band-group";

/**
 * The year chart of a song page (user, 2026-12-29; HSA-664): one bar for each year from 1961 to
 * 2015, counting the rows the page lists that have a year, stacked by the show's band group. It
 * shows only on a song with `CHART_LEAST_ROWS` or more dated rows in `CHART_LEAST_YEARS` or more
 * different years. Never on a place. Pure: the page's read gives it the rows it already holds.
 */

/** The first and the last year of the chart: one bar for each year between them. */
export const CHART_FIRST_YEAR = 1961;
export const CHART_LAST_YEAR = 2015;

/** The fewest dated rows, and the fewest different years, of a song with a chart. */
export const CHART_LEAST_ROWS = 20;
export const CHART_LEAST_YEARS = 10;

/** One row as the chart reads it: the year of its show (null when not known) and the band group of the show. */
export interface ChartRow {
  year: number | null;
  group: BandGroup;
}

/** One year's bar: its total, and a part for each band group with a row that year, in the band-group order. */
export interface ChartYear {
  year: number;
  total: number;
  parts: { group: BandGroup; count: number }[];
}

export interface YearChart {
  years: ChartYear[];
  /** The highest total of one year: the bar the chart labels. */
  highest: number;
}

/** The chart of the rows, or null when they do not meet the rule. A row with no year, or a year outside the chart, is left out. */
export function yearChart(rows: readonly ChartRow[]): YearChart | null {
  const counts = new Map<number, Map<BandGroup, number>>();
  let dated = 0;
  for (const row of rows) {
    if (row.year === null || row.year < CHART_FIRST_YEAR || row.year > CHART_LAST_YEAR) continue;
    dated += 1;
    const year = counts.get(row.year) ?? new Map<BandGroup, number>();
    year.set(row.group, (year.get(row.group) ?? 0) + 1);
    counts.set(row.year, year);
  }
  if (dated < CHART_LEAST_ROWS || counts.size < CHART_LEAST_YEARS) return null;
  const years: ChartYear[] = [];
  for (let year = CHART_FIRST_YEAR; year <= CHART_LAST_YEAR; year += 1) {
    const groups = counts.get(year);
    const parts = BAND_GROUPS.flatMap((group) => {
      const count = groups?.get(group) ?? 0;
      return count > 0 ? [{ group, count }] : [];
    });
    years.push({ year, total: parts.reduce((sum, part) => sum + part.count, 0), parts });
  }
  return { years, highest: Math.max(...years.map((one) => one.total)) };
}
