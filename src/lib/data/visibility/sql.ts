import { Prisma } from "@/generated/prisma/client";

/**
 * The visibility rule in raw SQL (HSA-269): the same database views as `filters.ts`, so a raw query
 * and a Prisma read give the same answer. A query never joins `entities` to read the flag itself.
 *
 * `record_visibility` answers for any record. For a set, a segment or a lineup entry, pass its kind:
 * the query then reads that kind's view (`set_visibility`, `segment_visibility`,
 * `lineup_entry_visibility`), plain joins that stay fast over the whole archive. All the views
 * hold one rule (migration `20261202120000_record_visibility`); `tests/db/visibility.test.ts`
 * checks that they agree.
 */

const VIEWS = {
  record: "record_visibility",
  set: "set_visibility",
  segment: "segment_visibility",
  lineupEntry: "lineup_entry_visibility",
} as const;

export type VisibilityKind = keyof typeof VIEWS;

/** A column reference such as `seg.id` or `le."bandId"`: an alias, a dot and a column. */
const COLUMN = /^[a-z_][a-z0-9_]*\.(?:[a-z_][a-z0-9_]*|"[A-Za-z_][A-Za-z0-9_]*")$/;

function column(text: string): Prisma.Sql {
  if (!COLUMN.test(text)) throw new Error(`Not a column reference: ${text}`);
  return Prisma.raw(text);
}

/** True when the record whose ID is in `idColumn` is public, through its parent too. */
export function isPublicSql(idColumn: string, kind: VisibilityKind = "record"): Prisma.Sql {
  return Prisma.sql`EXISTS (SELECT 1 FROM ${Prisma.raw(VIEWS[kind])} rv WHERE rv.id = ${column(idColumn)} AND rv."isPublic")`;
}

/** True when the optional reference in `idColumn` is empty or points at a public record. */
export function isNoneOrPublicSql(idColumn: string, kind: VisibilityKind = "record"): Prisma.Sql {
  return Prisma.sql`(${column(idColumn)} IS NULL OR ${isPublicSql(idColumn, kind)})`;
}
