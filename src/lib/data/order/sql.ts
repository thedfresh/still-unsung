import { Prisma } from "@/generated/prisma/client";

/**
 * The order rules in raw SQL (HSA-270, HSA-291): the same rules as `src/lib/order/`.
 *
 * - The show order has no SQL form: a raw query returns its shows, and the show index sorts them
 *   (`showIndex().sort(rows, ...)`, `show-index.ts`).
 * - The partial-date range: `withinDatesSql`, the SQL form of `liesWithin`.
 * - The name sort: `nameSortSql`, the SQL form of `sortName` (the function `sort_name`).
 */

/**
 * True when the show's whole known date lies inside the keys (`startKey` and `endKey` of the
 * range's ends, `src/lib/order/date-range.ts`). A null key leaves that end open. A show with no
 * year lies in no range. `alias` is the `shows` row.
 */
export function withinDatesSql(alias: string, fromKey: number | null, toKey: number | null): Prisma.Sql {
  const a = Prisma.raw(alias);
  const parts: Prisma.Sql[] = [Prisma.sql`${a}."dateYear" IS NOT NULL`];
  if (fromKey !== null) {
    parts.push(Prisma.sql`(${a}."dateYear" * 10000 + COALESCE(${a}."dateMonth", 0) * 100 + COALESCE(${a}."dateDay", 0)) >= ${fromKey}::int`);
  }
  if (toKey !== null) {
    parts.push(Prisma.sql`(${a}."dateYear" * 10000 + COALESCE(${a}."dateMonth", 99) * 100 + COALESCE(${a}."dateDay", 99)) <= ${toKey}::int`);
  }
  return Prisma.join(parts, " AND ");
}

/**
 * The show order as an `ORDER BY` list, the same rule as `compareShows`: `ORDER BY ${showOrderSql("sh")}`.
 * `alias` is the `shows` row. `tests/db/show-order.test.ts` checks that both agree.
 */
export function showOrderSql(alias: string): Prisma.Sql {
  const a = Prisma.raw(alias);
  return Prisma.sql`${a}."dateYear" ASC NULLS FIRST, ${a}."dateMonth" ASC NULLS FIRST, ${a}."dateDay" ASC NULLS FIRST,
    ${a}."orderOnDate" ASC NULLS LAST, ${a}."scheduledTime" ASC NULLS LAST,
    CASE lower(btrim(COALESCE(${a}."timeLabel", ''))) WHEN '' THEN 0 WHEN 'afternoon' THEN 1 WHEN 'early' THEN 2 WHEN 'late' THEN 3 ELSE 4 END,
    substring(${a}.slug FROM '^[0-9]{4}-(?:[0-9]{2}|xx)-(?:[0-9]{2}|xx)-([0-9]{1,6})$')::int ASC NULLS FIRST,
    ${a}.id ASC`;
}

/** The sort form of a name in SQL: `ORDER BY ${nameSortSql(Prisma.sql`b.name`)}, b.name, b.id`. */
export function nameSortSql(name: Prisma.Sql): Prisma.Sql {
  return Prisma.sql`sort_name(${name})`;
}
