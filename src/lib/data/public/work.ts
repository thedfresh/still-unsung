import { getPrisma } from "@/lib/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { PUBLIC_ENTITY } from "./visibility";

/** The shape of a public work. Every value is safe to show. */
export interface PublicWork {
  id: number;
  title: string;
  /** The other names listed on the page ("also known as"): only those switched on. */
  alsoKnownAs: string[];
}

/**
 * One public work. The select lists its fields. It never reads `matchSpellings` (private, item 142)
 * and never lists an other name that is not switched on to show on the page.
 */
export async function getPublicWork(id: number, db: PrismaClient = getPrisma()): Promise<PublicWork | null> {
  const row = await db.work.findFirst({
    where: { id, ...PUBLIC_ENTITY },
    select: { id: true, title: true, otherNames: true, shownOtherNames: true },
  });
  if (!row) return null;
  // A shown name must also be in the other names; keep the order of the other names.
  const shown = new Set(row.shownOtherNames);
  return { id: row.id, title: row.title, alsoKnownAs: row.otherNames.filter((name) => shown.has(name)) };
}
