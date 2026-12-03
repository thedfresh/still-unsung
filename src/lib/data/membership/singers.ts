import type { PrismaClient } from "@/generated/prisma/client";
import { visibleWhere } from "@/lib/data/visibility";

/**
 * The default singers of works, as person IDs, by work ID. A default singer is always a person
 * (data-model decision D11 drops the band column, which the code ignores). A private singer or a
 * private row is left out. With `workIds` null, every work: one query for the whole archive (94 rows).
 */
export async function defaultSingersOf(db: PrismaClient, workIds: number[] | null): Promise<Map<number, number[]>> {
  const rows = await db.workSinger.findMany({
    where: { ...(workIds === null ? {} : { workId: { in: workIds } }), personId: { not: null }, ...visibleWhere("workSinger"), person: visibleWhere("person") },
    orderBy: { id: "asc" },
    select: { workId: true, personId: true },
  });
  const out = new Map<number, number[]>();
  for (const row of rows) if (row.personId !== null) out.set(row.workId, [...(out.get(row.workId) ?? []), row.personId]);
  return out;
}
