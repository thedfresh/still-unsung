import type { PrismaClient } from "@/generated/prisma/client";
import { MODEL, typeOfTable } from "@/lib/content-access";
import { saveAndApply, type SaveResult } from "@/lib/data/changes/admin-save";
import { derivedOf } from "@/lib/data/changes/derived";
import { delegateOf, type Tx } from "@/lib/data/changes/rows";
import { collectParts, rootKey } from "@/lib/data/compound/parts";
import { NO_LOSSES, recordLosses, type RecordLosses } from "@/lib/data/compound/record-losses";
import { deletesFromEditor, recordBlocks, recordDeleteName } from "@/lib/data/compound/record-uses";
import { mainPlaceName } from "@/lib/data/labels/main-place-name";
import { recordGoesWords, type BlockGroup } from "@/lib/data/wording/record-delete";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { CurrentUser, Role } from "@/lib/roles";
import { recordDraftKey, type DraftKind } from "@/lib/validation/drafts";

/**
 * Delete a work, person, band, place or source with everything that hangs from it, from its
 * editor (HSA-402). The review reads `recordDeletePlan`: what goes, by kind and count, from the
 * shared walk (`collectParts`), and what blocks it, from `recordUses`, the same check the save
 * runs. The save is one `delete` with `withParts`, which the shared save expands (`expandEdits`)
 * and checks again, as it does for an agent's `delete_with_parts`. One changeset, so one Undo
 * brings it all back.
 */

/** The draft kind of each type's editor: the delete, and the merge, discard the kept draft too. */
export const DRAFT_OF: Record<string, DraftKind> = { Work: "work", Person: "person", Band: "band", Place: "place", Source: "source" };

/** What the editor's delete review shows. */
export interface RecordDeletePlan {
  type: string;
  id: number;
  /** The version the review read: the save refuses the delete when the record moved on. */
  rev: number;
  /** `work "Test Song"`. */
  name: string;
  /** What goes with the record, for example "2 versions", "3 citations". */
  goes: string[];
  /** What blocks the delete, each group with the places it is, linked. Empty when nothing does. */
  blocks: BlockGroup[];
  /** The save's refusal in words; null when the record can go. */
  refusal: string | null;
  /** What else changes when the record goes, without blocking: the other end of a link, the notes and pages that link to it. */
  losses: RecordLosses;
}

/** The review of a record's delete; null when the record does not exist. A fixed number of queries for each type of part. */
export async function recordDeletePlan(type: string, id: number, db: PrismaClient = getPrisma()): Promise<RecordDeletePlan | null> {
  if (!deletesFromEditor(type)) throw new AppError("invalid_input", `A ${type} is not deleted from a record editor.`);
  const tx = db as unknown as Tx;
  const root = { type, id };
  const row = (await delegateOf(tx, type).findUnique({ where: { id }, select: { rev: true } })) as { rev: number } | null;
  const name = await recordDeleteName(tx, root);
  if (!row || name === null) return null;
  const parts = (await collectParts(tx, [root])).get(rootKey(type, id)) ?? [];
  const gone = [root, ...parts];
  // One read of what blocks: the refusal and the groups come from it together.
  const { refusal, groups } = await recordBlocks(tx, root, gone, {}, name);
  // Robert Hunter: the refusal stands alone, and the review lists nothing that goes.
  if (refusal !== null && groups.length === 0) return { type, id, rev: row.rev, name, goes: [], blocks: [], refusal, losses: NO_LOSSES };
  const goes = recordGoesWords(parts);
  if (refusal !== null) return { type, id, rev: row.rev, name, goes, blocks: groups, refusal, losses: NO_LOSSES };
  return { type, id, rev: row.rev, name, goes, blocks: [], refusal: null, losses: await recordLosses(tx, gone) };
}

/** Delete the record with its parts, as one change. The editor's kept draft of the record goes too. */
export async function deleteRecord(input: { type: string; id: number; rev: number; evidence: unknown }, getUser?: (roles: readonly Role[]) => Promise<CurrentUser>): Promise<SaveResult> {
  if (!deletesFromEditor(input.type)) throw new AppError("invalid_input", `A ${input.type} is not deleted from a record editor.`);
  const draft = { kind: DRAFT_OF[input.type], key: recordDraftKey(input.id) };
  // The review already showed what goes, so apply it. A refusal is words for the review, not an error page.
  return saveAndApply(() => ({ edits: [{ op: "delete", type: input.type, id: input.id, rev: input.rev, withParts: true }], evidence: input.evidence, draft }), getUser);
}

/** The line the record list shows after a delete: what went, and whether an undo brought it back. */
export interface DeletedRecordLine {
  changesetId: number;
  name: string;
  goes: string[];
  undone: boolean;
}

/**
 * The name of a deleted record from its stored row; a place's from its first name in the same
 * change, as the review names it (`describeTarget`). A delete takes the names with the place; a
 * merge moves them to the place that stays (HSA-403): either way the item keeps the name as it was.
 */
export function nameBefore(type: string, before: Record<string, unknown>, items: ReadonlyArray<{ tableName: string; before: unknown }>, mainNameId: number | null = null): string {
  const kind = type === "Person" ? "person" : type.toLowerCase();
  const own = (before.title ?? before.name) as string | undefined;
  if (own) return `${kind} "${own}"`;
  // A place reads by its main name as it was (item 194): its mark, else its latest name.
  const names = items
    .filter((i) => i.tableName === MODEL.models.PlaceName.table)
    .map((i) => i.before as { id: number; name: string; position: number; placeId: number })
    .filter((name) => name.placeId === before.id);
  const main = mainPlaceName(names.sort((a, b) => a.position - b.position), mainNameId);
  return main ? `${kind} "${main.name}"` : kind;
}

/**
 * The record list's line after a delete (HSA-402), read from the change itself: the record by its
 * name as it was, and what went with it. Null when the change is not the delete of a record of
 * this type.
 */
export async function deletedRecordLine(type: string, changesetId: number, db: PrismaClient = getPrisma()): Promise<DeletedRecordLine | null> {
  // The root goes last: a part of the same type (none today) would come first.
  const change = await editorChangeRoot(type, changesetId, (roots) => roots.at(-1), db);
  if (!change) return null;
  const parts = change.items.filter((item) => item !== change.root).flatMap((item) => {
    const partType = typeOfTable(item.tableName);
    return partType ? [{ type: partType }] : [];
  });
  return { changesetId, name: change.name, goes: recordGoesWords(parts), undone: change.undone };
}

/** One delete item of a stored change. */
export interface DeleteItem {
  tableName: string;
  recordId: number;
  before: unknown;
  detail: unknown;
}

/**
 * The record that went in a change an editor sent its page to (a delete, HSA-402; a merge,
 * HSA-403): `pick` chooses it among the deletes of the type's table. With every delete of the
 * change, the record's name as it was, and whether the change was undone. Null when the type has no
 * such editor, the change is not applied or undone, or no delete fits. One query.
 */
export async function editorChangeRoot(type: string, changesetId: number, pick: (roots: DeleteItem[]) => DeleteItem | undefined, db: PrismaClient = getPrisma()) {
  if (!deletesFromEditor(type)) return null;
  // The deletes, and the place names a merge moves: a merged place is named by them.
  const names = MODEL.models.PlaceName.table;
  const change = await db.changeset.findUnique({ where: { id: changesetId }, select: { status: true, items: { where: { OR: [{ action: "DELETE" }, { tableName: names }] }, orderBy: { position: "asc" }, select: { action: true, tableName: true, recordId: true, before: true, detail: true } } } });
  if (!change || (change.status !== "APPLIED" && change.status !== "UNDONE")) return null;
  const deletes = change.items.filter((item) => item.action === "DELETE");
  const root = pick(deletes.filter((item) => item.tableName === MODEL.models[type].table));
  if (!root || !root.before) return null;
  const before = root.before as Record<string, unknown>;
  // A place deleted with its main name let go of the mark first; the delete kept it (`derived`).
  const mark = typeof before.mainNameId === "number" ? before.mainNameId : (derivedOf(root.detail)?.mainNameId ?? null);
  return { root, items: deletes, name: nameBefore(type, before, change.items, mark), undone: change.status === "UNDONE" };
}
