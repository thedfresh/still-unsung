import type { PrismaClient } from "@/generated/prisma/client";
import { MODEL, typeOfTable } from "@/lib/content-access";
import { saveAndApply, type SaveResult } from "@/lib/data/changes/admin-save";
import { delegateOf, type Tx } from "@/lib/data/changes/rows";
import { collectParts, rootKey } from "@/lib/data/compound/parts";
import { NO_LOSSES, recordLosses, type RecordLosses } from "@/lib/data/compound/record-losses";
import { deletesFromEditor, recordBlocks, recordDeleteName } from "@/lib/data/compound/record-uses";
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

/** The draft kind of each type's editor: the delete discards the kept draft too. */
const DRAFT_OF: Record<string, DraftKind> = { Work: "work", Person: "person", Band: "band", Place: "place", Source: "source" };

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

/** The name of a deleted record from its stored row; a place's from its first name in the same change, as the review names it (`describeTarget`). */
function nameBefore(type: string, before: Record<string, unknown>, items: ReadonlyArray<{ tableName: string; before: unknown }>): string {
  const kind = type === "Person" ? "person" : type.toLowerCase();
  const own = (before.title ?? before.name) as string | undefined;
  if (own) return `${kind} "${own}"`;
  const names = items.filter((i) => i.tableName === MODEL.models.PlaceName.table).map((i) => i.before as { name: string; position: number });
  const first = names.sort((a, b) => a.position - b.position)[0];
  return first ? `${kind} "${first.name}"` : kind;
}

/**
 * The record list's line after a delete (HSA-402), read from the change itself: the record by its
 * name as it was, and what went with it. Null when the change is not the delete of a record of
 * this type.
 */
export async function deletedRecordLine(type: string, changesetId: number, db: PrismaClient = getPrisma()): Promise<DeletedRecordLine | null> {
  if (!deletesFromEditor(type)) return null;
  const change = await db.changeset.findUnique({ where: { id: changesetId }, select: { status: true, items: { where: { action: "DELETE" }, orderBy: { position: "asc" }, select: { tableName: true, recordId: true, before: true } } } });
  if (!change || (change.status !== "APPLIED" && change.status !== "UNDONE")) return null;
  const table = MODEL.models[type].table;
  // The root goes last: a part of the same type (none today) would come first.
  const rootItem = change.items.filter((item) => item.tableName === table).at(-1);
  if (!rootItem || !rootItem.before) return null;
  const parts = change.items.filter((item) => item !== rootItem).flatMap((item) => {
    const partType = typeOfTable(item.tableName);
    return partType ? [{ type: partType }] : [];
  });
  return { changesetId, name: nameBefore(type, rootItem.before as Record<string, unknown>, change.items), goes: recordGoesWords(parts), undone: change.status === "UNDONE" };
}
