import { isUpdatable, writeRefusal } from "@/lib/content-access";
import { AppError } from "@/lib/errors";
import { readRow, delegateOf, type Tx } from "@/lib/data/changes/rows";
import type { AppliedItem } from "@/lib/data/changes/write-edits";
import { referrersOf } from "@/lib/data/compound/referrers";

/** Columns that do not tell two detail rows apart: the database sets them. */
const NOT_COMPARED = new Set(["id", "createdAt", "updatedAt"]);

/** Detail rows with a position that is unique inside their owner: they go after the survivor's own rows, in order. */
const POSITIONED: Readonly<Record<string, string>> = { SourceCreator: "sourceId" };

/**
 * A merge also moves the detail rows that point at the loser: a note attachment, an instrument, a
 * creator. They have no version number, so an edit cannot update them; the save does it while it
 * deletes the loser, and keeps each as an item (`before` and `after`) so an undo puts it back. A row
 * that the survivor already has in the same form (the same instrument) is deleted instead. Returns
 * the items, numbered from `from`.
 */
export async function repointDetailRows(tx: Tx, from: number, type: string, loserId: number, survivorId: number): Promise<AppliedItem[]> {
  const items: AppliedItem[] = [];
  for (const [model, fields] of referrersOf(type)) {
    if (model === "Changeset" || isUpdatable(model)) continue;
    const owner = POSITIONED[model];
    const rows = await delegateOf(tx, model).findMany({ where: { OR: fields.map((field) => ({ [field]: loserId })) }, orderBy: owner ? { position: "asc" } : { id: "asc" } });
    let next = owner ? (((await delegateOf(tx, model).findFirst({ where: { [owner]: survivorId }, orderBy: { position: "desc" } }))?.position as number | undefined) ?? -1) + 1 : 0;
    for (const row of rows) {
      const refused = writeRefusal(model, "update", "ADMIN");
      if (refused) throw new AppError("invalid_input", `${model} ${String(row.id)} points at ${type} ${loserId}, and ${refused}`);
      const before = await readRow(tx, model, row.id as number);
      const moved: Record<string, unknown> = Object.fromEntries(fields.filter((field) => row[field] === loserId).map((field) => [field, survivorId]));
      // The position is where a row stands, not what it is: a twin has the same person and role at any position.
      const same = Object.fromEntries(Object.entries({ ...row, ...moved }).filter(([name]) => !NOT_COMPARED.has(name) && !(owner && name === "position")));
      const twin = await delegateOf(tx, model).findFirst({ where: { ...same, NOT: { id: row.id } }, select: { id: true } });
      const index = from + items.length;
      if (twin) {
        await delegateOf(tx, model).deleteMany({ where: { id: row.id } });
        items.push({ index, op: "delete", type: model, id: row.id as number, expectedRev: null, before, after: null });
        continue;
      }
      if (owner) moved.position = next++;
      await delegateOf(tx, model).updateMany({ where: { id: row.id }, data: moved });
      items.push({ index, op: "update", type: model, id: row.id as number, expectedRev: null, before, after: await readRow(tx, model, row.id as number) });
    }
  }
  return items;
}
