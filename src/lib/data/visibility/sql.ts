import { Prisma } from "@/generated/prisma/client";
import { ruleOf, type VisibleKind } from "./rules";
import type { Viewer } from "./where";

/**
 * The visibility rule in raw SQL (HSA-290): generated from the same table as `visibleWhere`
 * (`rules.ts`), so a raw query and a Prisma read give the same answer. A query never joins
 * `entities` to read the flag itself. Each call makes nested `EXISTS` tests on primary keys.
 */

/** A column reference such as `seg.id` or `le."bandId"`: an alias, a dot and a column. */
const COLUMN = /^[a-z_][a-z0-9_]*\.(?:[a-z_][a-z0-9_]*|"[A-Za-z_][A-Za-z0-9_]*")$/;

function column(text: string): Prisma.Sql {
  if (!COLUMN.test(text)) throw new Error(`Not a column reference: ${text}`);
  return Prisma.raw(text);
}

function test(kind: VisibleKind, id: Prisma.Sql, depth: number, inside?: VisibleKind): Prisma.Sql {
  const { table } = ruleOf(kind);
  // A read limited to a parent that the same query already proved public tests that parent no more (`visibleWithin`).
  const parents = ruleOf(kind).parents.filter((parent) => parent.kind !== inside);
  const e = Prisma.raw(`vis_e${depth}`);
  if (parents.length === 0) {
    return Prisma.sql`EXISTS (SELECT 1 FROM entities ${e} WHERE ${e}.id = ${id} AND ${e}."isPublic")`;
  }
  const alias = `vis_t${depth}`;
  const checks: Prisma.Sql[] = [];
  for (const parent of parents) {
    const ref = Prisma.raw(`${alias}."${parent.column}"`);
    const inner = test(parent.kind, ref, depth + 1);
    checks.push(parent.optional ? Prisma.sql`(${ref} IS NULL OR ${inner})` : inner);
  }
  const all = checks.reduce((sum, one) => Prisma.sql`${sum} AND ${one}`, Prisma.sql`TRUE`);
  const t = Prisma.raw(alias);
  return Prisma.sql`EXISTS (SELECT 1 FROM ${Prisma.raw(table ?? "")} ${t} JOIN entities ${e} ON ${e}.id = ${t}.id WHERE ${t}.id = ${id} AND ${e}."isPublic" AND ${all})`;
}

/** True when the record of `kind` whose ID is in `idColumn` is public, through its parents too. */
export function visibleSql(kind: VisibleKind, idColumn: string, viewer: Viewer = "public"): Prisma.Sql {
  return viewer === "admin" ? Prisma.sql`TRUE` : test(kind, column(idColumn), 0);
}

/**
 * The same, for a record read inside a parent that the query already limits to public ones (the
 * segments of public sets): the parent `inside` is not tested again. The SQL form of `visibleWithin`.
 */
export function visibleWithinSql(kind: VisibleKind, inside: VisibleKind, idColumn: string, viewer: Viewer = "public"): Prisma.Sql {
  return viewer === "admin" ? Prisma.sql`TRUE` : test(kind, column(idColumn), 0, inside);
}

/** True when the note `noteAlias` is public: the SQL form of `PUBLIC_NOTE` (a note has its own flag, not an entity). */
export function publicNoteSql(noteAlias: string): Prisma.Sql {
  return column(`${noteAlias}."isPublic"`);
}

/** True when the optional reference in `idColumn` is empty or points at a public record of `kind`. */
export function visibleOrNoneSql(kind: VisibleKind, idColumn: string, viewer: Viewer = "public"): Prisma.Sql {
  if (viewer === "admin") return Prisma.sql`TRUE`;
  return Prisma.sql`(${column(idColumn)} IS NULL OR ${visibleSql(kind, idColumn)})`;
}
