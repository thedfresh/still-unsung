import type { Prisma, PrismaClient } from "@/generated/prisma/client";

/**
 * The facts a source supports (HSA-532): the citations that use the source, on any record, public
 * or not. The admin sources list's "Facts cited" column (`sourceCitationCounts`) and its "Not cited
 * yet" chip (`sourceNotCitedWhere`) read this one rule.
 */

/** The number of citations that use each of these sources; a source with none is absent. One query. */
export async function sourceCitationCounts(db: PrismaClient, ids: readonly number[]): Promise<Map<number, number>> {
  if (ids.length === 0) return new Map();
  const rows = await db.citation.groupBy({ by: ["sourceId"], where: { sourceId: { in: [...ids] } }, _count: { _all: true } });
  return new Map(rows.flatMap((row) => (row.sourceId === null ? [] : [[row.sourceId, row._count._all] as const])));
}

/** The sources that no citation uses. */
export function sourceNotCitedWhere(): Prisma.SourceWhereInput {
  return { citedBy: { none: {} } };
}
