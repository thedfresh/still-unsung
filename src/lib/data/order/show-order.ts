import type { Prisma } from "@/generated/prisma/client";

/**
 * The one show order (HSA-291), in two forms that must agree: `compareShows` for
 * rows in memory and `showOrderSql` (`sql.ts`) for a raw query. This file is the only place the
 * rule is written; the SQL form copies it. `tests/db/show-order.test.ts` checks that they agree.
 *
 * The order (data-model item 95 as amended, HSA-284):
 * 1. the date parts, a missing year, month or day first;
 * 2. the scheduled time, whatever its certainty (a label's default time sorts like a sourced
 *    one); a show with a time goes before a show without one; 24:00 is the last time of its date;
 * 3. the order on the date (`orderOnDate`); a show with one goes before a show without;
 * 4. the ID.
 *
 * The label is not in the order: a label gives its show a default time instead. Where two shows
 * on one date still tie on time, the save asks for an order on the date (`dateAndTimeKey`).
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

/** Compare two shows in the one show order: the earlier show first. */
export function compareShows(a: ShowOrderKey, b: ShowOrderKey): number {
  return (
    compareNullable(a.dateYear, b.dateYear, "first", numbers) ||
    compareNullable(a.dateMonth, b.dateMonth, "first", numbers) ||
    compareNullable(a.dateDay, b.dateDay, "first", numbers) ||
    compareNullable(a.scheduledTime, b.scheduledTime, "last", (x, y) => x.getTime() - y.getTime()) ||
    compareNullable(a.orderOnDate, b.orderOnDate, "last", numbers) ||
    a.id - b.id
  );
}

/**
 * The shows that may be on a date typed as a year (`1978`): those that start in that year or
 * before and end in it or after. A show with no end ends in its own year. The caller then checks
 * the month and the day (`showIsOnDate`), which depend on the show's partial parts.
 */
export function showsInYearWhere(year: number): Prisma.ShowWhereInput {
  return { dateYear: { lte: year }, OR: [{ dateEndYear: { gte: year } }, { dateEndYear: null, dateYear: { gte: year } }] };
}

/** The shows with no stored year. */
export const UNDATED_SHOWS_WHERE: Prisma.ShowWhereInput = { dateYear: null };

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

/**
 * The years of the shows that match `where`, each once, oldest first (HSA-502: the year links of
 * the admin's Shows index). A show adds each year from its start to its end, so a show that runs
 * into the new year is in both years, as `showsInYearWhere` finds it. A show with no year adds none.
 */
export async function orderedShowYears(
  db: { show: { findMany(args: { where?: Prisma.ShowWhereInput; select: typeof YEAR_SPAN_SELECT }): Promise<Array<{ dateYear: number | null; dateEndYear: number | null }>> } },
  where: Prisma.ShowWhereInput = {},
): Promise<number[]> {
  const rows = await db.show.findMany({ where, select: YEAR_SPAN_SELECT });
  return [...new Set(rows.flatMap(showYears))].sort((a, b) => a - b);
}

/**
 * Each year a show runs in, oldest first: from its start to its end, so a show that runs into the
 * new year is in both years, as `showsInYearWhere` finds it. A show with no year has none.
 */
export function showYears(show: { dateYear: number | null; dateEndYear: number | null }): number[] {
  if (show.dateYear === null) return [];
  const last = show.dateEndYear !== null && show.dateEndYear > show.dateYear ? show.dateEndYear : show.dateYear;
  const years: number[] = [];
  for (let year = show.dateYear; year <= last; year += 1) years.push(year);
  return years;
}

const YEAR_SPAN_SELECT = { dateYear: true, dateEndYear: true } as const;

/** The fields that place a show on its date and time. */
export type DateAndTime = Pick<ShowOrderKey, "dateYear" | "dateMonth" | "dateDay" | "scheduledTime">;

/**
 * The key of a show's full date and time: two shows with the same key tie on both, so only the
 * order on the date can separate them (item 95, save rule 5). Two shows with no time on one date
 * tie too. Null when the date is not a full date.
 */
export function dateAndTimeKey(show: DateAndTime): string | null {
  if (show.dateYear === null || show.dateMonth === null || show.dateDay === null) return null;
  return `${show.dateYear}-${show.dateMonth}-${show.dateDay} ${show.scheduledTime?.getTime() ?? "none"}`;
}
