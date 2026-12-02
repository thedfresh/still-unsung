import type { PrismaClient } from "@/generated/prisma/client";
import { segmentCounts } from "@/lib/data/counting";

/** The numbered segments of a show with their number and "continued" mark, as the show page reads them. */
export async function numbersOf(db: PrismaClient, showId: number): Promise<Map<number, { number: number; continued: boolean }>> {
  const ids = (await db.segmentFact.findMany({ where: { showId }, select: { id: true } })).map((row) => row.id);
  const counts = await segmentCounts(db, ids);
  return new Map([...counts].flatMap(([id, count]) => (count.number === null ? [] : [[id, { number: count.number, continued: count.continued }] as const])));
}
