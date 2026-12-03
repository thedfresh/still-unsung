import type { Prisma } from "@/generated/prisma/client";

/**
 * The one show order (HSA-291, architecture 2.3), in two forms that must agree: `compareShows` for
 * rows in memory and `showOrderSql` (`sql.ts`) for a raw query. This file is the only place the
 * rule is written; the SQL form copies it. `tests/db/show-order.test.ts` checks that they agree.
 *
 * Prisma `orderBy` cannot express the label rank or the slug number, so a Prisma read gets its
 * order from `orderedShowIds` or from the show index, which sort with `compareShows`.
 *
 * The order is the one of the old `show_order` view, ported unchanged (HSA-291):
 * 1. the date parts, a missing year, month or day first;
 * 2. the order on the date (`orderOnDate`); a show with one goes before a show without;
 * 3. the scheduled time; a show with a time goes before a show without one;
 * 4. the label rank, not case-sensitive: no label, afternoon, early, late, then any other label;
 * 5. the number at the end of the slug (`1971-xx-xx-2`); a slug without one goes first;
 * 6. the ID.
 *
 * HSA-284 changes this rule here (time before the order on the date, time certainty, default
 * times). Nothing else changes: also change `showOrderSql` in `sql.ts`.
 */

/** The fields of a show that the order reads. */
export interface ShowOrderKey {
  id: number;
  slug: string | null;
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
  slug: true,
  dateYear: true,
  dateMonth: true,
  dateDay: true,
  scheduledTime: true,
  orderOnDate: true,
  timeLabel: true,
} as const;

type Nulls = "first" | "last";

/** Compare two values where a missing value goes first or last. */
function compareNullable<T>(a: T | null, b: T | null, nulls: Nulls, compare: (x: T, y: T) => number): number {
  if (a === null || b === null) {
    if (a === b) return 0;
    return (a === null ? -1 : 1) * (nulls === "first" ? 1 : -1);
  }
  return compare(a, b);
}

const numbers = (a: number, b: number) => a - b;

const LABEL_RANK: Record<string, number> = { "": 0, afternoon: 1, early: 2, late: 3 };

/** The rank of the label: none 0, afternoon 1, early 2, late 3, any other label 4. Case and edge spaces do not count. */
function labelRank(show: ShowOrderKey): number {
  return LABEL_RANK[(show.timeLabel ?? "").replace(/^ +| +$/g, "").toLowerCase()] ?? 4;
}

/** The number at the end of a slug like `1961-07-xx-2`, or null. */
function slugNumber(show: ShowOrderKey): number | null {
  const match = /^[0-9]{4}-(?:[0-9]{2}|xx)-(?:[0-9]{2}|xx)-([0-9]{1,6})$/.exec(show.slug ?? "");
  return match ? Number(match[1]) : null;
}

/** Compare two shows in the one show order: the earlier show first. */
export function compareShows(a: ShowOrderKey, b: ShowOrderKey): number {
  return (
    compareNullable(a.dateYear, b.dateYear, "first", numbers) ||
    compareNullable(a.dateMonth, b.dateMonth, "first", numbers) ||
    compareNullable(a.dateDay, b.dateDay, "first", numbers) ||
    compareNullable(a.orderOnDate, b.orderOnDate, "last", numbers) ||
    compareNullable(a.scheduledTime, b.scheduledTime, "last", (x, y) => x.getTime() - y.getTime()) ||
    labelRank(a) - labelRank(b) ||
    compareNullable(slugNumber(a), slugNumber(b), "first", numbers) ||
    a.id - b.id
  );
}

/**
 * The IDs of the shows that match `where`, in the one show order (`desc`: the exact reverse). One
 * query for the keys, then `compareShows`. Use it where a Prisma read needs the order.
 */
export async function orderedShowIds(
  db: { show: { findMany(args: { where?: Prisma.ShowWhereInput; select: typeof SHOW_ORDER_SELECT }): Promise<ShowOrderKey[]> } },
  where: Prisma.ShowWhereInput = {},
  direction: "asc" | "desc" = "asc",
): Promise<number[]> {
  const rows = await db.show.findMany({ where, select: SHOW_ORDER_SELECT });
  const ids = rows.sort(compareShows).map((row) => row.id);
  return direction === "desc" ? ids.reverse() : ids;
}
