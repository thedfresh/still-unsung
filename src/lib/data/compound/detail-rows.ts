import { isUpdatable, writeRefusal } from "@/lib/content-access";
import { AppError } from "@/lib/errors";
import { readRow, delegateOf, type Tx } from "@/lib/data/changes/rows";
import type { AppliedItem } from "@/lib/data/changes/write-edits";
import { NOT_COMPARED, droppedRows } from "@/lib/data/compound/merge-twins";
import { referrersOf } from "@/lib/data/compound/referrers";

/** Detail rows with a position that is unique inside their owner: they go after the survivor's own rows, in order. */
const POSITIONED: Readonly<Record<string, string>> = { SourceCreator: "sourceId" };

/** The columns of a changeset the merge writes: the evidence it names. The undo compares only these. */
export const EVIDENCE_COLUMNS =["id", "sourceId", "recordingId", "contributorId"] as const;
const evidenceOf = (row: Record<string, unknown>) => Object.fromEntries(EVIDENCE_COLUMNS.map((name) => [name, row[name]]));

/**
 * A merge also moves the detail rows that point at the loser: a note attachment, an instrument, a
 * creator. They have no version number, so an edit cannot update them; the save does it while it
 * deletes the loser, and keeps each as an item (`before` and `after`) so an undo puts it back. A row
 * that the survivor already has in the same form (the same instrument) is deleted instead. The
 * detail rows of a row that goes (a twin, a self-link: `droppedRows`) move to its twin, or go.
 * The evidence of saved changes moves too: each changeset that names the loser as its source or
 * contributor names the survivor, as an item, so one undo points it back. Returns the items,
 * numbered from `from`.
 */
export async function repointDetailRows(tx: Tx, from: number, type: string, loserId: number, survivorId: number): Promise<AppliedItem[]> {
  const items: AppliedItem[] = [];
  const dropped = await droppedRows(tx, type, loserId, survivorId);
  const sources = [{ type, from: loserId, to: survivorId as number | null }, ...dropped.map((row) => ({ type: row.model, from: row.id, to: row.keep }))];
  for (const [index, source] of sources.entries()) {
    for (const [model, fields] of referrersOf(source.type)) {
      if (model === "Changeset") {
        // The evidence is the loser's only: a row that goes is never evidence.
        if (index === 0) items.push(...(await moveEvidence(tx, from + items.length, fields, loserId, survivorId)));
        continue;
      }
      if (isUpdatable(model)) continue;
      // The position is unique inside the owner (a source's creators): only a merge of the owner renumbers.
      const owner = index === 0 && POSITIONED[model] && fields.includes(POSITIONED[model]) ? POSITIONED[model] : undefined;
      const rows = await delegateOf(tx, model).findMany({ where: { OR: fields.map((field) => ({ [field]: source.from })) }, orderBy: owner ? { position: "asc" } : { id: "asc" } });
      let next = owner ? (((await delegateOf(tx, model).findFirst({ where: { [owner]: survivorId }, orderBy: { position: "desc" } }))?.position as number | undefined) ?? -1) + 1 : 0;
      for (const row of rows) {
        const refused = writeRefusal(model, "update", "ADMIN");
        if (refused) throw new AppError("invalid_input", `${model} ${String(row.id)} points at ${source.type} ${source.from}, and ${refused}`);
        const before = await readRow(tx, model, row.id as number);
        const moved: Record<string, unknown> = Object.fromEntries(fields.filter((field) => row[field] === source.from).map((field) => [field, source.to]));
        // The position is where a row stands, not what it is: a twin has the same person and role at any position.
        const same = Object.fromEntries(Object.entries({ ...row, ...moved }).filter(([name]) => !NOT_COMPARED.has(name) && !(owner && name === "position")));
        const twin = source.to === null || (await delegateOf(tx, model).findFirst({ where: { ...same, NOT: { id: row.id } }, select: { id: true } }));
        const at = from + items.length;
        if (twin) {
          await delegateOf(tx, model).deleteMany({ where: { id: row.id } });
          items.push({ index: at, op: "delete", type: model, id: row.id as number, expectedRev: null, before, after: null });
          continue;
        }
        if (owner) moved.position = next++;
        await delegateOf(tx, model).updateMany({ where: { id: row.id }, data: moved });
        items.push({ index: at, op: "update", type: model, id: row.id as number, expectedRev: null, before, after: await readRow(tx, model, row.id as number) });
      }
    }
  }
  return items;
}

/** Point the changesets that name the loser as evidence at the survivor. Each is an item: the undo points it back. */
async function moveEvidence(tx: Tx, from: number, fields: string[], loserId: number, survivorId: number): Promise<AppliedItem[]> {
  const items: AppliedItem[] = [];
  const rows = await delegateOf(tx, "Changeset").findMany({ where: { OR: fields.map((field) => ({ [field]: loserId })) }, orderBy: { id: "asc" } });
  for (const row of rows) {
    const moved = Object.fromEntries(fields.filter((field) => row[field] === loserId).map((field) => [field, survivorId]));
    await delegateOf(tx, "Changeset").updateMany({ where: { id: row.id }, data: moved });
    items.push({ index: from + items.length, op: "update", type: "Changeset", id: row.id as number, expectedRev: null, before: evidenceOf(row), after: evidenceOf({ ...row, ...moved }) });
  }
  return items;
}
