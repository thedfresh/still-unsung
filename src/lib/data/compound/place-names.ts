import { AppError } from "@/lib/errors";
import type { Tx } from "@/lib/data/changes/rows";
import type { RawEdit } from "@/lib/data/compound/delete";

/**
 * Switch shows to another name of their place (HSA-245; data-model item 81). One update of each
 * show, so one change and one undo. The show keeps its place: the new name must be a name of the
 * place the show already has (rule 6; the database holds it with a compound key). The place
 * editor's list and the MCP `preview_action` tool both call this one builder, so the two paths
 * make the same edits.
 */
export async function switchPlaceNameEdits(tx: Tx, showIds: readonly number[], placeNameId: number): Promise<RawEdit[]> {
  const ids = [...new Set(showIds)];
  if (ids.length === 0) throw new AppError("invalid_input", "Name at least one show to switch.");
  const name = await tx.placeName.findUnique({ where: { id: placeNameId }, select: { placeId: true, name: true } });
  if (!name) throw new AppError("not_found", `Place name ${placeNameId} does not exist.`);
  const shows = await tx.show.findMany({ where: { id: { in: ids } }, select: { id: true, rev: true, placeId: true, placeNameId: true } });
  const missing = ids.find((id) => !shows.some((show) => show.id === id));
  if (missing !== undefined) throw new AppError("not_found", `Show ${missing} does not exist.`);
  const elsewhere = shows.find((show) => show.placeId !== name.placeId);
  if (elsewhere) throw new AppError("invalid_input", `Show ${elsewhere.id} is not at the place of the name "${name.name}". A show keeps its place: pick a name of that place.`);
  const changing = shows.filter((show) => show.placeNameId !== placeNameId).sort((a, b) => a.id - b.id);
  if (changing.length === 0) throw new AppError("invalid_input", `Every one of these shows already has the name "${name.name}".`);
  return changing.map((show) => ({ op: "update", type: "Show", id: show.id, rev: show.rev, fields: { placeNameId } }));
}
