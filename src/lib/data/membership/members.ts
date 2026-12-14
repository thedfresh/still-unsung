import type { PrismaClient } from "@/generated/prisma/client";

/**
 * The number of members of each of these bands (HSA-532: the admin bands list's Members column):
 * the people with a member entry on the band (a lineup entry at band level, item 84), public or not.
 * A person who joined twice counts once. A band with none is absent. One query.
 */
export async function bandMemberCounts(db: PrismaClient, bandIds: readonly number[]): Promise<Map<number, number>> {
  if (bandIds.length === 0) return new Map();
  const pairs = await db.lineupEntry.groupBy({ by: ["bandId", "personId"], where: { bandId: { in: [...bandIds] } } });
  const counts = new Map<number, number>();
  for (const pair of pairs) if (pair.bandId !== null) counts.set(pair.bandId, (counts.get(pair.bandId) ?? 0) + 1);
  return counts;
}
