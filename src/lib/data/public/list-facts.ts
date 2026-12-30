import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { listFacts, type ListFacts } from "@/lib/shows/show-filters";
import { listedShowFlags } from "./show-list";

/**
 * The archive's show facts for a list page that does not list shows (HSA-670, the Songs page):
 * every listed show, how many have a setlist and a recording, and the ends of their years. The
 * same shows and the same rule (`listFacts`) as the header of `/shows`.
 */
export async function readListedShowFacts(db: PrismaClient = getPrisma()): Promise<{ facts: ListFacts; span: { first: number; last: number } | null }> {
  const { flags, span } = await listedShowFlags(db);
  return { facts: listFacts(flags), span };
}
