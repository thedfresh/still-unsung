import { isUpdatable } from "@/lib/content-access";
import { AppError } from "@/lib/errors";
import { delegateOf, type Tx } from "@/lib/data/changes/rows";
import { collectParts, rootKey, type Part, type Root } from "@/lib/data/compound/parts";

/** One edit as the shared save takes it: the shape of the MCP tool. */
export type RawEdit = Record<string, unknown>;

export interface DeleteRoot {
  type: string;
  id: number;
  /** The version the caller read. Read here when it is left out. */
  rev?: number;
}

const deleteOf = (part: Part): RawEdit => ({ op: "delete", type: part.type, id: part.id, ...(part.rev === undefined ? {} : { rev: part.rev }) });

/**
 * The edits that delete records with everything that hangs from them (architecture 3.1,
 * `deleteWithParts`): the parts first, each record once, and the roots last. The save puts the
 * deletes in an order the database allows. One call is one changeset, so one undo brings all of it
 * back. A record that only points at a root (a segment that performs a work) is not a part: the
 * save refuses the delete and names it. `keep` names records to leave out of the delete, with
 * everything below them: segments that the same call moves to another set first.
 */
export async function deleteEdits(tx: Tx, roots: readonly DeleteRoot[], keep: readonly Root[] = []): Promise<RawEdit[]> {
  const rows = await Promise.all(roots.map((root) => delegateOf(tx, root.type).findUnique({ where: { id: root.id } })));
  const known = roots.map((root, i) => {
    if (!rows[i]) throw new AppError("not_found", `${root.type} ${root.id} does not exist.`);
    return { ...root, ...(isUpdatable(root.type) ? { rev: root.rev ?? (rows[i]!.rev as number) } : {}) };
  });
  const parts = await collectParts(tx, known, { keep });
  const seen = new Set<string>();
  const edits: RawEdit[] = [];
  for (const root of known) {
    for (const part of parts.get(rootKey(root.type, root.id)) ?? []) {
      const key = rootKey(part.type, part.id);
      if (seen.has(key)) continue;
      seen.add(key);
      edits.push(deleteOf(part));
    }
  }
  for (const root of known) edits.push(deleteOf(root));
  return edits;
}
