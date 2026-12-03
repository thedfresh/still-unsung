import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { visibleWhere } from "@/lib/data/visibility";

/**
 * Place roll-up (HSA-185). A show is attached to the most specific place known (data-model item
 * 36), nearly always a venue. A count or list of a place's shows includes every place inside it,
 * at any depth (venue → city → region → country), so a city counts the shows at its venues.
 * `UNION` (not `UNION ALL`) stops a loop if a place were ever made its own ancestor.
 */
export async function countShowsInPlace(placeId: number, db: PrismaClient = getPrisma()): Promise<{ direct: number; inside: number }> {
  const [row] = await db.$queryRaw<{ direct: bigint; inside: bigint }[]>`
    WITH RECURSIVE tree(id) AS (
      SELECT ${placeId}::int
      UNION
      SELECT p.id FROM places p JOIN tree ON p."parentId" = tree.id
    )
    SELECT
      (SELECT count(*) FROM shows WHERE "placeId" = ${placeId}) AS direct,
      (SELECT count(*) FROM shows WHERE "placeId" IN (SELECT id FROM tree)) AS inside`;
  return { direct: Number(row?.direct ?? 0), inside: Number(row?.inside ?? 0) };
}

/**
 * The visible places among these places and every place inside them, at any depth: the show list's
 * place filter. Two queries (every place, and the visible ones); the tree is walked in memory. The
 * walk crosses every place, then the visibility rule keeps the visible ones, so a show at a
 * private place matches no place filter. A loop in the data stops at a place already seen.
 */
export async function visiblePlacesInside(rootIds: number[], db: PrismaClient = getPrisma()): Promise<Set<number>> {
  const [rows, visibleRows] = await Promise.all([
    db.place.findMany({ select: { id: true, parentId: true } }),
    db.place.findMany({ where: visibleWhere("place"), select: { id: true } }),
  ]);
  const children = new Map<number, number[]>();
  for (const row of rows) if (row.parentId !== null) children.set(row.parentId, [...(children.get(row.parentId) ?? []), row.id]);
  const seen = new Set<number>();
  const pending = [...rootIds];
  for (let id = pending.pop(); id !== undefined; id = pending.pop()) {
    if (seen.has(id)) continue;
    seen.add(id);
    pending.push(...(children.get(id) ?? []));
  }
  return new Set(visibleRows.filter((row) => seen.has(row.id)).map((row) => row.id));
}

/** The IDs of a place and of every place inside it, at any depth. A filter of the shows list uses it. */
export async function placeIdsInside(placeId: number, db: PrismaClient = getPrisma()): Promise<number[]> {
  const rows = await db.$queryRaw<{ id: number }[]>`
    WITH RECURSIVE tree(id) AS (
      SELECT ${placeId}::int
      UNION
      SELECT p.id FROM places p JOIN tree ON p."parentId" = tree.id
    )
    SELECT id FROM tree`;
  return rows.map((row) => row.id);
}
