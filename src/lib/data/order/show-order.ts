import type { Prisma } from "@/generated/prisma/client";

/**
 * The one show order (HSA-291, architecture 2.3), in two forms that must agree: `showOrderBy` for a
 * database read and `compareShows` for rows already in memory. This file is the only place the
 * order is written. `tests/db/show-order.test.ts` checks that the two agree.
 *
 * The order:
 * 1. the date parts, a missing year, month or day first;
 * 2. the scheduled time; a show with a time goes before a show without one;
 * 3. the order on the date (`orderOnDate`); a show with one goes before a show without;
 * 4. the label: no label first, then the labels as plain text (afternoon, early, late, other);
 * 5. the ID.
 *
 * The time certainty and the default times arrive with ticket D10. Then the time step changes
 * here, and the label step goes. Nothing else changes.
 */

/** The fields of a show that the order reads. */
export interface ShowOrderKey {
  id: number;
  dateYear: number | null;
  dateMonth: number | null;
  dateDay: number | null;
  scheduledTime: Date | null;
  orderOnDate: number | null;
  timeLabel: string | null;
}

/** The `select` that gives a show its `ShowOrderKey`. */
export const SHOW_ORDER_SELECT = {
  id: true,
  dateYear: true,
  dateMonth: true,
  dateDay: true,
  scheduledTime: true,
  orderOnDate: true,
  timeLabel: true,
} as const;

type Nulls = "first" | "last";

/**
 * Sort shows in the one show order: `orderBy: showOrderBy("desc")` lists the newest first. The
 * descending order is the exact reverse of the ascending one.
 */
export function showOrderBy(direction: "asc" | "desc" = "asc"): Prisma.ShowOrderByWithRelationInput[] {
  const down = direction === "desc";
  const by = (nulls: Nulls) => ({ sort: direction, nulls: down ? (nulls === "first" ? "last" : "first") : nulls }) as const;
  return [
    { dateYear: by("first") },
    { dateMonth: by("first") },
    { dateDay: by("first") },
    { scheduledTime: by("last") },
    { orderOnDate: by("last") },
    { timeLabel: by("first") },
    { id: direction },
  ];
}

/** Compare two values where a missing value goes first or last. */
function compareNullable<T>(a: T | null, b: T | null, nulls: Nulls, compare: (x: T, y: T) => number): number {
  if (a === null || b === null) {
    if (a === b) return 0;
    return (a === null ? -1 : 1) * (nulls === "first" ? 1 : -1);
  }
  return compare(a, b);
}

const numbers = (a: number, b: number) => a - b;

/** The label as order text: no label (null, empty) is `null`. */
function labelOf(show: ShowOrderKey): string | null {
  const text = show.timeLabel?.trim() ?? "";
  return text === "" ? null : text;
}

/** Compare two shows in the one show order: the earlier show first. The same order as `showOrderBy()`. */
export function compareShows(a: ShowOrderKey, b: ShowOrderKey): number {
  return (
    compareNullable(a.dateYear, b.dateYear, "first", numbers) ||
    compareNullable(a.dateMonth, b.dateMonth, "first", numbers) ||
    compareNullable(a.dateDay, b.dateDay, "first", numbers) ||
    compareNullable(a.scheduledTime, b.scheduledTime, "last", (x, y) => x.getTime() - y.getTime()) ||
    compareNullable(a.orderOnDate, b.orderOnDate, "last", numbers) ||
    compareNullable(labelOf(a), labelOf(b), "first", (x, y) => x.localeCompare(y, "en")) ||
    a.id - b.id
  );
}
