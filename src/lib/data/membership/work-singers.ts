import type { PrismaClient } from "@/generated/prisma/client";
import { countedPlayWhere } from "@/lib/data/counting";
import { allOf, visibleWhere, visibleWithin } from "@/lib/data/visibility";
import { defaultSingersOf } from "./singers";

/**
 * Who sang each work, for the song list's "who sang it" filter (architecture P7): the work's
 * default singers, and the people with a vocal entry on a counted play of it. Whole archive, two
 * queries. Hunter is not listed by this rule: he sings every sung play with no other singer, so
 * a filter on him would match every song (`sangAt` gives his own list, play by play).
 */
export async function singersByWork(db: PrismaClient): Promise<Map<number, Set<number>>> {
  const [defaults, vocals] = await Promise.all([
    defaultSingersOf(db, null),
    db.vocalEntry.findMany({
      where: allOf(visibleWithin("vocalEntry", "segment"), { segment: allOf(countedPlayWhere(), { workId: { not: null } }), person: visibleWhere("person") }),
      select: { personId: true, segment: { select: { workId: true } } },
    }),
  ]);
  const out = new Map<number, Set<number>>();
  const add = (workId: number | null, personId: number | null) => {
    if (workId !== null && personId !== null) out.set(workId, (out.get(workId) ?? new Set<number>()).add(personId));
  };
  for (const [workId, people] of defaults) for (const personId of people) add(workId, personId);
  for (const row of vocals) add(row.segment.workId, row.personId);
  return out;
}
