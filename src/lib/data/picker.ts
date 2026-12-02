import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { nameSortSql } from "@/lib/data/order";
import { sortByName } from "@/lib/order/names";
import type { EditChoice } from "@/lib/shows/edit-types";

export const PICKER_KINDS = ["work", "place", "band", "person"] as const;
export type PickerKind = (typeof PICKER_KINDS)[number];

/** One result of a record search, for a picker. */
export interface PickerChoice {
  id: number;
  label: string;
  /** A short line under the label: a work's variants, a place's other names. */
  hint: string | null;
  /** For a place: its names in position order, so the show can pick one. */
  names?: EditChoice[];
}

const LIMIT = 15;
/** The pattern for a part match with `ILIKE`: the characters `%`, `_` and backslash match themselves. */
function likePattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, "\\$&")}%`;
}

/**
 * The IDs of the first `LIMIT` records in the one name sort, read in the database
 * (`nameSortSql`), so a short search with many matches still gives the first by name. `table`
 * and `nameColumn` are fixed names from this file, never user text. `where` is the match, or
 * nothing for an empty search.
 */
async function firstIdsByName(db: PrismaClient, table: string, nameColumn: Prisma.Sql, where: Prisma.Sql | null): Promise<number[]> {
  const rows = await db.$queryRaw<{ id: number }[]>(
    Prisma.sql`SELECT t.id FROM ${Prisma.raw(table)} t ${where ? Prisma.sql`WHERE ${where}` : Prisma.empty}
      ORDER BY ${nameSortSql(nameColumn)}, ${nameColumn}, t.id LIMIT ${LIMIT}`,
  );
  return rows.map((row) => row.id);
}

/** Put the rows in the order of the IDs. */
function inIdOrder<T extends { id: number }>(ids: number[], rows: T[]): T[] {
  const byId = new Map(rows.map((row) => [row.id, row]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}

/** A work's variant names, each once, in the one name sort: the picker's and the suggestions' hint. */
export function variantNames(versions: { variants: { name: string }[] }[]): string[] {
  return sortByName([...new Set(versions.flatMap((version) => version.variants.map((variant) => variant.name)))], (name) => name);
}

/**
 * The one "matches an other name" rule for each record type, as SQL on the table alias `t`.
 * Works also match on the match spellings (private, item 142). To add an other-name column,
 * change it here: `idsByOtherName` and `searchPicker` both use this. The pattern is a bound
 * parameter; the table name is a fixed value from the type.
 */
function otherNameMatchSql(table: "works" | "people", pattern: string): Prisma.Sql {
  const names = table === "works" ? Prisma.sql`t."otherNames" || t."matchSpellings"` : Prisma.sql`t."otherNames"`;
  return Prisma.sql`EXISTS (SELECT 1 FROM unnest(${names}) AS o WHERE o ILIKE ${pattern})`;
}

/**
 * The IDs of the works or people with an other name that holds the text, ignoring case. Prisma
 * has no part-match on a text list. For works, the match spellings count too (private, item
 * 142). This is one parameterised query. The characters `%`, `_` and backslash in the text match themselves.
 */
export async function idsByOtherName(db: PrismaClient, table: "works" | "people", text: string): Promise<number[]> {
  const rows = await db.$queryRaw<{ id: number }[]>(
    Prisma.sql`SELECT t.id FROM ${Prisma.raw(table)} t WHERE ${otherNameMatchSql(table, likePattern(text))} LIMIT 200`,
  );
  return rows.map((row) => row.id);
}

/** The most variant names shown with a work: enough to tell works apart, not a list. */
const VARIANT_LIMIT = 6;

/**
 * Search records by name for a picker (works by title or other name; places by any name;
 * bands and people by name). At most 15 results, the first in the one name sort: the database
 * sorts and limits (`firstIdsByName`). The caller has already checked the sign-in.
 */
export async function searchPicker(kind: PickerKind, q: string, db: PrismaClient = getPrisma()): Promise<PickerChoice[]> {
  const text = q.trim();
  const pattern = likePattern(text);
  if (kind === "work") {
    // The other-name match sits in this query, not in `idsByOtherName` (which caps its IDs).
    const where = text ? Prisma.sql`(t.title ILIKE ${pattern} OR ${otherNameMatchSql("works", pattern)})` : null;
    const ids = await firstIdsByName(db, "works", Prisma.sql`t.title`, where);
    const rows = await db.work.findMany({
      where: { id: { in: ids } },
      select: { id: true, title: true, versions: { select: { variants: { select: { name: true } } } } },
    });
    return inIdOrder(ids, rows).map((row) => {
      const variants = variantNames(row.versions);
      const shown = variants.slice(0, VARIANT_LIMIT).join(", ");
      return {
        id: row.id,
        label: row.title,
        hint: variants.length === 0 ? null : `Variants: ${shown}${variants.length > VARIANT_LIMIT ? ", …" : ""}`,
      };
    });
  }
  if (kind === "place") {
    // A place's label is its first name by position.
    const label = Prisma.sql`COALESCE((SELECT pn.name FROM place_names pn WHERE pn."placeId" = t.id ORDER BY pn.position LIMIT 1), '')`;
    const ids = await firstIdsByName(db, "places", label, text ? Prisma.sql`EXISTS (SELECT 1 FROM place_names m WHERE m."placeId" = t.id AND m.name ILIKE ${pattern})` : null);
    const rows = await db.place.findMany({
      where: { id: { in: ids } },
      select: { id: true, names: { orderBy: { position: "asc" }, select: { id: true, name: true } } },
    });
    return inIdOrder(ids, rows).map((row) => ({
      id: row.id,
      label: row.names[0]?.name ?? `Place ${row.id}`,
      hint: row.names.length > 1 ? `Also: ${row.names.slice(1).map((n) => n.name).join(", ")}` : null,
      names: row.names.map((n) => ({ id: n.id, label: n.name })),
    }));
  }
  if (kind === "band") {
    const ids = await firstIdsByName(db, "bands", Prisma.sql`t.name`, text ? Prisma.sql`t.name ILIKE ${pattern}` : null);
    const rows = await db.band.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });
    return inIdOrder(ids, rows).map((row) => ({ id: row.id, label: row.name, hint: null }));
  }
  const where = text ? Prisma.sql`(t.name ILIKE ${pattern} OR ${otherNameMatchSql("people", pattern)})` : null;
  const ids = await firstIdsByName(db, "people", Prisma.sql`t.name`, where);
  const rows = await db.person.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });
  return inIdOrder(ids, rows).map((row) => ({ id: row.id, label: row.name, hint: null }));
}
