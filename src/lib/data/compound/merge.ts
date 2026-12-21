import { mergeRefusal } from "@/lib/compound/kinds";
import { mergedNames } from "@/lib/compound/merge-names";
import { isUpdatable, writeRefusal } from "@/lib/content-access";
import { AppError } from "@/lib/errors";
import { delegateOf, readRow, type Tx } from "@/lib/data/changes/rows";
import { linkedMergeRefusal } from "@/lib/data/rules/record-rules";
import { referrersOf } from "@/lib/data/compound/referrers";
import type { RawEdit } from "@/lib/data/compound/delete";
import { droppedRows, lineupJoin, twinOf } from "@/lib/data/compound/merge-twins";

/**
 * The edits that merge a record into another of its kind (`merge`): every record
 * that points at the loser points at the survivor instead, and the last edit deletes the loser. The
 * delete carries `mergeInto`, so the save also points the loser's old addresses and its own address
 * at the survivor, in one hop. The survivor keeps its key and its slug, and takes the loser's
 * name as an other name (`mergedNames`, HSA-403). A row that is a twin of one the survivor has, and
 * a link that would join the survivor to itself, go (`droppedRows`); a suite's links take the
 * positions after the survivor's own. The evidence of saved changes moves in the save too. Admin
 * only; the caller checks the path. A detail row with no version number (a note attachment) is
 * moved by the save.
 */
export async function mergeEdits(tx: Tx, input: { type: string; loserId: number; loserRev?: number; survivorId: number }): Promise<RawEdit[]> {
  const { type, loserId, survivorId } = input;
  // `readRow` carries the public flag, which the merge compares.
  const [loser, survivor] = await Promise.all([readRow(tx, type, loserId), readRow(tx, type, survivorId)]);
  const refusal = mergeRefusal(type, loser, survivor, loserId, survivorId) ?? (await linkedMergeRefusal(tx, type, loserId, survivorId));
  if (refusal) throw new AppError("invalid_input", refusal);
  const edits: RawEdit[] = [];
  /** The update of a row, once: a row that two rules move gets one edit with both columns. */
  const update = (model: string, row: Record<string, unknown>, fields: Record<string, unknown>) => {
    const found = edits.find((edit) => edit.op === "update" && edit.type === model && edit.id === row.id);
    if (found) found.fields = { ...(found.fields as Record<string, unknown>), ...fields };
    else edits.push({ op: "update", type: model, id: row.id as number, rev: row.rev as number, fields });
  };
  // The rows that go: a twin of a row the survivor has, and a link that would join a record to itself.
  const dropped = await droppedRows(tx, type, loserId, survivorId);
  const goes = new Set(dropped.map((row) => `${row.model}:${row.id}`));
  // A place's names move first: a show keeps its name row, and the name must be at the survivor before the show points there.
  const referrers = [...referrersOf(type)].sort(([a], [b]) => Number(b === "PlaceName") - Number(a === "PlaceName"));
  // The loser's names go below the survivor's own, so its latest name, its public name and its slug stay.
  const lowest = type === "Place" ? (((await delegateOf(tx, "PlaceName").findFirst({ where: { placeId: survivorId }, orderBy: { position: "asc" } }))?.position as number | undefined) ?? null) : null;
  let nextName = 0;
  // The loser's suite links go after the survivor's own parts: the position is unique in a suite.
  let nextPart = type === "Work" ? (((await delegateOf(tx, "SuitePart").findFirst({ where: { suiteWorkId: survivorId }, orderBy: { position: "desc" } }))?.position as number | undefined) ?? 0) + 1 : 0;
  for (const [model, fields] of referrers) {
    // The evidence of a change moves with the merge, as a detail row of the save (`repointDetailRows`).
    // A detail row with no version number is moved by the save itself (`repointDetailRows`).
    if (model === "Changeset" || !isUpdatable(model)) continue;
    const rows = await delegateOf(tx, model).findMany({ where: { OR: fields.map((field) => ({ [field]: loserId })) }, orderBy: model === "PlaceName" || model === "SuitePart" ? { position: "asc" } : { id: "asc" } });
    // The names keep their order, just under the survivor's lowest one.
    if (model === "PlaceName") nextName = lowest === null ? 0 : lowest - rows.length;
    for (const row of rows) {
      if (model === type && row.id === loserId) continue;
      if (goes.has(`${model}:${row.id}`)) continue;
      // The survivor already has this outside ID: the loser's is a twin, and goes.
      if (model === "ExternalId" && (await delegateOf(tx, model).findFirst({ where: { entityId: survivorId, linkSystemId: row.linkSystemId, value: row.value }, select: { id: true } }))) {
        edits.push({ op: "delete", type: model, id: row.id, rev: row.rev });
        continue;
      }
      const refused = writeRefusal(model, "update", "ADMIN");
      if (refused) throw new AppError("invalid_input", `${model} ${String(row.id)} points at ${type} ${loserId}, and ${refused}`);
      const pointing = fields.filter((field) => row[field] === loserId);
      // A show keeps the very place name it used: the name rows move to the survivor in the same save.
      const keepName = type === "Place" && model === "Show" && row.placeNameId !== null ? { placeNameId: row.placeNameId } : {};
      // The survivor that pointed at the loser (a place inside its twin) takes the loser's own value.
      const values = Object.fromEntries(pointing.map((field) => [field, model === type && row.id === survivorId ? (loser![field] === survivorId ? null : loser![field]) : survivorId]));
      // A place name takes a free position below the survivor's names: the position is unique in a place.
      const position = model === "PlaceName" ? { position: nextName++ } : model === "SuitePart" && pointing.includes("suiteWorkId") ? { position: nextPart++ } : {};
      // A citation's via source is never its own source (item 201): when both become the survivor, the via goes.
      const moved = { ...row, ...values };
      const noVia = model === "Citation" && moved.viaSourceId !== null && moved.viaSourceId === moved.sourceId ? { viaSourceId: null } : {};
      update(model, row, { ...values, ...keepName, ...position, ...noVia });
    }
  }
  // A row that goes: what hangs from it moves to its twin (or goes with a self-link), then it goes.
  for (const row of dropped) {
    for (const [model, fields] of referrersOf(row.model)) {
      if (model === "Changeset" || !isUpdatable(model)) continue;
      const attached = await delegateOf(tx, model).findMany({ where: { OR: fields.map((field) => ({ [field]: row.id })) }, orderBy: { id: "asc" } });
      for (const child of attached) {
        if (goes.has(`${model}:${child.id}`) || edits.some((edit) => edit.op === "delete" && edit.type === model && edit.id === child.id)) continue;
        const moved = { ...child, ...Object.fromEntries(fields.filter((field) => child[field] === row.id).map((field) => [field, row.keep])) };
        const same = row.keep !== null && (model === "ExternalId" ? await delegateOf(tx, model).findFirst({ where: { entityId: row.keep, linkSystemId: child.linkSystemId, value: child.value }, select: { id: true } }) : await twinOf(tx, model, moved, fields.filter((field) => child[field] === row.id)));
        if (row.keep === null || same) edits.push({ op: "delete", type: model, id: child.id, rev: child.rev });
        else update(model, child, Object.fromEntries(fields.filter((field) => child[field] === row.id).map((field) => [field, row.keep])));
      }
    }
    // The kept lineup entry sings when the copy sings; its instruments are joined with the detail rows.
    if (row.keep !== null && (await lineupJoin(tx, row))?.sings) {
      const kept = await delegateOf(tx, row.model).findUnique({ where: { id: row.keep } });
      if (kept) update(row.model, kept, { sings: true });
    }
    edits.push({ op: "delete", type: row.model, id: row.id, rev: row.rev });
  }
  // The loser's name, and its other names, become other names of the survivor (HSA-403), in the
  // same change: search still finds the record by the name it had. One update of the survivor.
  const names = mergedNames(type, loser!, survivor!);
  if (names) update(type, survivor!, names);
  edits.push({ op: "delete", type, id: loserId, ...(isUpdatable(type) ? { rev: input.loserRev ?? (loser!.rev as number) } : {}), mergeInto: survivorId });
  return edits;
}

/** The save's own check of a merge: a survivor of the same kind that exists, public like the loser, never Hunter as the loser. */
export async function checkMerge(tx: Tx, index: number, edit: { type: string; id?: number; mergeInto?: number }, before: Record<string, unknown>): Promise<void> {
  const survivor = await readRow(tx, edit.type, edit.mergeInto as number);
  const refusal = mergeRefusal(edit.type, before, survivor, edit.id as number, edit.mergeInto as number) ?? (await linkedMergeRefusal(tx, edit.type, edit.id as number, edit.mergeInto as number));
  if (refusal) throw new AppError("invalid_input", `Edit ${index}: ${refusal}`);
}
