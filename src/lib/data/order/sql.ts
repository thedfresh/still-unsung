import { Prisma } from "@/generated/prisma/client";

/**
 * The order rules in raw SQL (HSA-270): the same view and rules as `filters.ts` and
 * `src/lib/order/`, so a raw query and a Prisma read give the same order.
 *
 * - The show order: join `show_order` once (`joinShowOrder`) and sort by `<alias>.ordinal`.
 * - The partial-date range: `withinDatesSql`, the SQL form of `liesWithin`.
 * - The name sort: `nameSortSql`, the SQL form of `sortName` (the function `sort_name`).
 */

/** `JOIN show_order <alias> ON <alias>.id = <showId>`: then sort by `<alias>.ordinal`. */
export function joinShowOrder(showId: string, alias = "so"): Prisma.Sql {
  return Prisma.sql`JOIN show_order ${Prisma.raw(alias)} ON ${Prisma.raw(alias)}.id = ${Prisma.raw(showId)}`;
}

/** The ordinal of one show, as a value: `<alias>.ordinal < ${ordinalOfShowSql(id)}`. */
export function ordinalOfShowSql(showId: number): Prisma.Sql {
  return Prisma.sql`(SELECT so_one.ordinal FROM show_order so_one WHERE so_one.id = ${showId}::int)`;
}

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

/** The sort form of a name in SQL: `ORDER BY ${nameSortSql(Prisma.sql`b.name`)}, b.name, b.id`. */
export function nameSortSql(name: Prisma.Sql): Prisma.Sql {
  return Prisma.sql`sort_name(${name})`;
}
