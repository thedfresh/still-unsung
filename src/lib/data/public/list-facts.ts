import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { bandListFacts, listFacts, type BandListFacts, type ListFacts } from "@/lib/shows/show-filters";
import { listedShowFlags, listedShowsByBand } from "./show-list";

/**
 * The archive's show facts for a list page that does not list shows (HSA-670, the Songs page):
 * every listed show, how many have a setlist and a recording, and the ends of their years. The
 * same shows and the same rule (`listFacts`) as the header of `/shows`.
 */
export async function readListedShowFacts(db: PrismaClient = getPrisma()): Promise<{ facts: ListFacts; span: { first: number; last: number } | null }> {
  const { flags, span } = await listedShowFlags(db);
  return { facts: listFacts(flags), span };
}

/**
 * The band list's key facts (HSA-681): every listed show as solo, with a band, or a guest
 * appearance, by the page's own sections (`bandListFacts`). The same shows as the header of
 * `/shows`, so the three add up to its count of shows.
 */
export async function readBandListFacts(db: PrismaClient = getPrisma()): Promise<BandListFacts> {
  return bandListFacts(await listedShowsByBand(db));
}
