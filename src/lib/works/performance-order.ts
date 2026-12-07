import { compareNames } from "@/lib/order/names";

/**
 * The order of the rows on a song page (P8): by date (the order the counting module gives), by
 * band name or by gap, each way. A row with no value for the column (no band, no gap) comes last
 * in both ways, in date order. Pure: no database, no React. It sorts a list; it never decides which
 * plays count, and it never works out a gap.
 */
export const PERFORMANCE_SORTS = ["date", "band", "gap"] as const;
export type PerformanceSort = (typeof PERFORMANCE_SORTS)[number];

export const PERFORMANCE_DIRECTIONS = ["asc", "desc"] as const;
export type PerformanceDirection = (typeof PERFORMANCE_DIRECTIONS)[number];

export interface PerformanceOrder {
  sort: PerformanceSort;
  dir: PerformanceDirection;
}

/** The order a click on a column header gives: the other way when the column is the sort now, else its first way. */
export function nextOrder(current: PerformanceOrder, column: PerformanceSort): PerformanceOrder {
  if (current.sort === column) return { sort: column, dir: current.dir === "asc" ? "desc" : "asc" };
  return { sort: column, dir: "asc" };
}

/** Sort rows that come in date order. */
export function orderPerformances<T extends { gap: number | null; band: { name: string } | null }>(rows: readonly T[], { sort, dir }: PerformanceOrder): T[] {
  if (sort === "date") return dir === "asc" ? [...rows] : [...rows].reverse();
  const at = new Map(rows.map((row, index) => [row, index]));
  const sign = dir === "asc" ? 1 : -1;
  const compare = (a: T, b: T): number => (sort === "gap" ? (a.gap ?? 0) - (b.gap ?? 0) : compareNames(a.band?.name ?? "", b.band?.name ?? ""));
  const missing = (row: T) => (sort === "gap" ? row.gap === null : row.band === null);
  return [...rows].sort((a, b) => {
    const dateOrder = (at.get(a) ?? 0) - (at.get(b) ?? 0);
    if (missing(a) || missing(b)) return (missing(a) ? 1 : 0) - (missing(b) ? 1 : 0) || dateOrder;
    return sign * compare(a, b) || dateOrder;
  });
}
