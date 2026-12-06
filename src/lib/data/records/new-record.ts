import { modelInfo } from "@/lib/content-access";
import { saveAdminChanges, type SaveResult } from "@/lib/data/changes/admin-save";
import { usualWorkKindId } from "@/lib/data/wording/songs";
import { getPrisma } from "@/lib/db";
import { NEW_RECORD_TYPE, newListRecordEdits, readNewName, type NewRecordKindName } from "@/lib/records/new-record";
import type { CurrentUser, Role } from "@/lib/roles";

/**
 * Make a new record from its admin list page (HSA-401). One save through the shared admin save,
 * so every save rule runs and the change has an Undo. A song reads the usual work kind here.
 */

/** A saved new record carries its ID, so the form can open its editor. */
export type NewRecordResult = Exclude<SaveResult, { status: "saved" }> | (Extract<SaveResult, { status: "saved" }> & { recordId: number });

/** What the form sends: the kind, the name or title, and the evidence. */
export interface NewRecordInput {
  kind: NewRecordKindName;
  name: string;
  evidence: unknown;
}

/** The kind a new song takes, from the list in its order. */
async function newWorkKindId(): Promise<number | null> {
  return usualWorkKindId(await getPrisma().workKind.findMany({ orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true, name: true } }));
}

/** Save a new record with the evidence the form named. */
export async function createListRecord(input: NewRecordInput, getUser?: (roles: readonly Role[]) => Promise<CurrentUser>): Promise<NewRecordResult> {
  const read = readNewName(input.kind, input.name);
  if (!read.ok) return { status: "blocked", messages: [read.error] };
  const workKindId = input.kind === "work" ? await newWorkKindId() : null;
  if (input.kind === "work" && workKindId === null) return { status: "blocked", messages: ["The work kind list is empty: add a work kind first."] };
  const result = await saveAdminChanges({ edits: newListRecordEdits(input.kind, read.name, workKindId), evidence: input.evidence }, getUser);
  // A new record changes no stored address, so the save never stops at a review: a preview here is a bug.
  if (result.status === "preview") throw new Error("A new record's save stopped at a review; nothing was saved.");
  if (result.status !== "saved") return result;
  const item = await getPrisma().changesetItem.findFirstOrThrow({
    where: { changesetId: result.changesetId, tableName: modelInfo(NEW_RECORD_TYPE[input.kind]).table, action: "CREATE" },
    select: { recordId: true },
  });
  return { ...result, recordId: item.recordId };
}
