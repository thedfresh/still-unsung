import { mergeRefusal } from "@/lib/compound/kinds";
import { isUpdatable, writeRefusal } from "@/lib/content-access";
import { AppError } from "@/lib/errors";
import { delegateOf, type Tx } from "@/lib/data/changes/rows";
import { referrersOf } from "@/lib/data/compound/referrers";
import type { RawEdit } from "@/lib/data/compound/delete";

/**
 * The edits that merge a record into another of its kind (architecture 3.1, `merge`): every record
 * that points at the loser points at the survivor instead, and the last edit deletes the loser. The
 * delete carries `mergeInto`, so the save also points the loser's old addresses and its own address
 * at the survivor, in one hop. The survivor keeps its key and its slug. Admin only; the caller
 * checks the path. A detail row with no version number (a note attachment) is moved by the save.
 */
export async function mergeEdits(tx: Tx, input: { type: string; loserId: number; loserRev?: number; survivorId: number }): Promise<RawEdit[]> {
  const { type, loserId, survivorId } = input;
  const [loser, survivor] = await Promise.all([delegateOf(tx, type).findUnique({ where: { id: loserId } }), delegateOf(tx, type).findUnique({ where: { id: survivorId } })]);
  const refusal = mergeRefusal(type, loser, survivor, loserId, survivorId);
  if (refusal) throw new AppError("invalid_input", refusal);
  const edits: RawEdit[] = [];
  for (const [model, fields] of referrersOf(type)) {
    // The evidence of a change is history: the save refuses the delete and says so.
    // A detail row with no version number is moved by the save itself (`repointDetailRows`).
    if (model === "Changeset" || !isUpdatable(model)) continue;
    const rows = await delegateOf(tx, model).findMany({ where: { OR: fields.map((field) => ({ [field]: loserId })) }, orderBy: { id: "asc" } });
    for (const row of rows) {
      if (model === type && row.id === loserId) continue;
      const refused = writeRefusal(model, "update", "ADMIN");
      if (refused) throw new AppError("invalid_input", `${model} ${String(row.id)} points at ${type} ${loserId}, and ${refused}`);
      const pointing = fields.filter((field) => row[field] === loserId);
      // The survivor that pointed at the loser (a place inside its twin) takes the loser's own value.
      const values = Object.fromEntries(pointing.map((field) => [field, model === type && row.id === survivorId ? (loser![field] === survivorId ? null : loser![field]) : survivorId]));
      edits.push({ op: "update", type: model, id: row.id, rev: row.rev, fields: values });
    }
  }
  edits.push({ op: "delete", type, id: loserId, ...(isUpdatable(type) ? { rev: input.loserRev ?? (loser!.rev as number) } : {}), mergeInto: survivorId });
  return edits;
}
