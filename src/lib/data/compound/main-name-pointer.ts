import type { Tx } from "@/lib/data/changes/rows";
import type { ParsedEdit } from "@/lib/validation/content";

/** What a delete keeps in `derived` of the pointers the call cleared (a work's display version, a place's main name), so an undo sets them back. */
export function clearedPointers(type: string, id: number, cleared: { displayVersions: Map<number, number>; mainNames: Map<number, number> }): { displayVersionId?: number; mainNameId?: number } {
  const displayVersionId = type === "Work" ? cleared.displayVersions.get(id) : undefined;
  const mainNameId = type === "Place" ? cleared.mainNames.get(id) : undefined;
  return { ...(displayVersionId === undefined ? {} : { displayVersionId }), ...(mainNameId === undefined ? {} : { mainNameId }) };
}

/**
 * A place points at its main name (item 194) and each name points at the place, so the two cannot
 * go in either order. When one call deletes a place and its main name, clear the pointer first, as
 * `clearDisplayVersions` does for a work. Returns each such place with the name it pointed at: the
 * delete keeps it in `derived`, and an undo sets it back.
 */
export async function clearMainNames(tx: Tx, edits: ParsedEdit[]): Promise<Map<number, number>> {
  const cleared = new Map<number, number>();
  const ids = (type: string) => edits.filter((e) => e.op === "delete" && e.type === type && e.id !== undefined).map((e) => e.id as number);
  const placeIds = ids("Place");
  if (placeIds.length === 0) return cleared;
  const names = new Set(ids("PlaceName"));
  for (const place of await tx.place.findMany({ where: { id: { in: placeIds }, mainNameId: { not: null } }, select: { id: true, mainNameId: true } })) {
    if (!names.has(place.mainNameId as number)) continue;
    cleared.set(place.id, place.mainNameId as number);
    await tx.place.updateMany({ where: { id: place.id }, data: { mainNameId: null } });
  }
  return cleared;
}
