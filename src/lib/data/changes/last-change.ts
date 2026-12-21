import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";

/**
 * When the archive last changed: the newest apply time of an applied changeset, or null when
 * nothing was ever applied. Every content edit goes through the shared save, and every apply (an
 * undo too) writes a new applied changeset with the time of that apply. One lookup on the
 * changesets' `(status, appliedAt)` index, never a scan. The plain public server's stored show
 * list reads it to know when to build the list again (HSA-614, HSA-632).
 */
export async function lastAppliedChange(db: PrismaClient = getPrisma()): Promise<Date | null> {
  const newest = await db.changeset.aggregate({ where: { status: "APPLIED" }, _max: { appliedAt: true } });
  return newest._max.appliedAt;
}
