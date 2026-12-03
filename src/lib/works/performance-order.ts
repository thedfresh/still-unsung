/**
 * The order of the rows on a song page (P8): by date (the order the counting module gives), or by
 * gap, the longest gap first. A row with no gap (the debut, a heard row) comes last, in date order.
 * Pure: no database, no React. It sorts a list; it never decides which plays count.
 */
export const PERFORMANCE_SORTS = ["date", "gap"] as const;
export type PerformanceSort = (typeof PERFORMANCE_SORTS)[number];

export function orderByGap<T extends { gap: number | null }>(rows: readonly T[], sort: PerformanceSort): T[] {
  if (sort === "date") return [...rows];
  const at = new Map(rows.map((row, index) => [row, index]));
  return [...rows].sort((a, b) => {
    const dateOrder = (at.get(a) ?? 0) - (at.get(b) ?? 0);
    if (a.gap === null || b.gap === null) return (a.gap === null ? 1 : 0) - (b.gap === null ? 1 : 0) || dateOrder;
    return b.gap - a.gap || dateOrder;
  });
}
