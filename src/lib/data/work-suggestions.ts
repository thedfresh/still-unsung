import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { nameSortSql } from "@/lib/data/order";
import { variantNames } from "@/lib/data/picker";
import { getPrisma } from "@/lib/db";
import { FOLD_FROM, FOLD_TO, foldName } from "@/lib/fold-name";

/** One suggestion for a setlist row: a work, with the name that matched and its default delivery. */
export interface WorkSuggestion {
  id: number;
  label: string;
  /** A short line: the other name or variant that matched, or the variants. */
  hint: string | null;
  /** True when the typed text is exactly the work's title, an other name or a variant name. */
  exact: boolean;
  /** The work's default delivery, for the row's chips. Null when the work has none. */
  defaultDelivery: string | null;
}

/** The most suggestions for one row. */
export const SUGGESTION_LIMIT = 6;
const VARIANT_LIMIT = 4;

/**
 * The works for the title field of a setlist row. The text and the names fold the same way
 * (`foldName`: no case, accents, "&" or punctuation). A work matches by its title, an other name
 * a match spelling or the name of one of its variants. Order: exact, then starts-with, then contains,
 * then the title in the one name sort; at most six.
 * The caller has already checked the sign-in.
 */
export async function searchWorkSuggestions(q: string, db: PrismaClient = getPrisma()): Promise<WorkSuggestion[]> {
  const text = foldName(q);
  if (text === "") return [];
  const starts = `${text}%`;
  const inside = `%${text}%`;
  const rows = await db.$queryRaw<{ id: number; name: string; rank: number; spelling: boolean }[]>`
    SELECT d.id, d.name, d.rank, d.spelling
    FROM (
      SELECT DISTINCT ON (m.id) m.id, m.name, m.rank, m.spelling
      FROM (
        SELECT n.id, n.name, n.spelling,
          CASE WHEN x.f = ${text} THEN 0 WHEN x.f LIKE ${starts} THEN 1 ELSE 2 END AS rank
        FROM (
          SELECT w.id, w.title AS name, false AS spelling FROM works w
          UNION ALL SELECT w.id, o AS name, false AS spelling FROM works w CROSS JOIN LATERAL unnest(w."otherNames") AS o
          UNION ALL SELECT w.id, o AS name, true AS spelling FROM works w CROSS JOIN LATERAL unnest(w."matchSpellings") AS o
          UNION ALL SELECT v."workId" AS id, va.name, false AS spelling FROM variants va JOIN versions v ON v.id = va."versionId"
        ) n
        CROSS JOIN LATERAL (SELECT regexp_replace(translate(lower(n.name), ${FOLD_FROM}, ${FOLD_TO}), '[^a-z0-9]', '', 'g') AS f) x
        WHERE x.f LIKE ${inside}
      ) m
      ORDER BY m.id, m.rank, m.spelling
    ) d
    JOIN works w ON w.id = d.id
    ORDER BY d.rank, ${nameSortSql(Prisma.sql`w.title`)}, w.title, d.id
    LIMIT ${SUGGESTION_LIMIT}`;
  const works = await db.work.findMany({
    where: { id: { in: rows.map((row) => row.id) } },
    select: { id: true, title: true, defaultDelivery: true, versions: { select: { variants: { select: { name: true } } } } },
  });
  const byId = new Map(works.map((work) => [work.id, work]));
  return rows.flatMap((row) => {
    const work = byId.get(row.id);
    if (!work) return [];
    const variants = variantNames(work.versions);
    const shown = `${variants.slice(0, VARIANT_LIMIT).join(", ")}${variants.length > VARIANT_LIMIT ? ", …" : ""}`;
    // A match spelling is private: the suggestion shows the title, never the spelling (item 142).
    const hint = row.spelling ? (variants.length > 0 ? `Variants: ${shown}` : null) : row.name !== work.title ? `Also called: ${row.name}` : variants.length > 0 ? `Variants: ${shown}` : null;
    return [{ id: work.id, label: work.title, hint, exact: row.rank === 0, defaultDelivery: work.defaultDelivery }];
  });
}
