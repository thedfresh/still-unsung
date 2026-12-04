import type { Tx } from "@/lib/data/changes/rows";
import type { ParsedEdit } from "@/lib/validation/content";

/**
 * A work points at its display version and each version points at the work, so the two cannot go
 * in either order. When one call deletes a work and its display version, clear the pointer first.
 * Returns each such work with the version it pointed at: the delete keeps it in `derived`, and an
 * undo sets it back.
 */
export async function clearDisplayVersions(tx: Tx, edits: ParsedEdit[]): Promise<Map<number, number>> {
  const cleared = new Map<number, number>();
  const ids = (type: string) => edits.filter((e) => e.op === "delete" && e.type === type && e.id !== undefined).map((e) => e.id as number);
  const workIds = ids("Work");
  if (workIds.length === 0) return cleared;
  const versions = new Set(ids("Version"));
  for (const work of await tx.work.findMany({ where: { id: { in: workIds }, displayVersionId: { not: null } }, select: { id: true, displayVersionId: true } })) {
    if (!versions.has(work.displayVersionId as number)) continue;
    cleared.set(work.id, work.displayVersionId as number);
    await tx.work.updateMany({ where: { id: work.id }, data: { displayVersionId: null } });
  }
  return cleared;
}
