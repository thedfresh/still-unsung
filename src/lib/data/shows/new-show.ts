import { modelInfo } from "@/lib/content-access";
import { saveAdminChanges, type SaveResult } from "@/lib/data/changes/admin-save";
import { isUsualShowType } from "@/lib/data/wording/shows";
import { getPrisma } from "@/lib/db";
import type { CurrentUser, Role } from "@/lib/roles";
import { newShowEdits, readNewShow, type NewShowFields } from "@/lib/shows/new-show";
import { ordersForNewShow } from "./show-times";

/**
 * Make a new show from the admin show list (HSA-347). One save through the shared admin save, so
 * every save rule runs and the change has an Undo. Read here, then checked again by the save: the
 * usual show type, and the orders the date needs (rule 5).
 */

/** A saved new show carries its ID, so the form can open its editor. */
export type NewShowResult = Exclude<SaveResult, { status: "saved" }> | (Extract<SaveResult, { status: "saved" }> & { showId: number });

/** The show type a new show takes: the usual one, else the first of the list. */
async function newShowTypeId(): Promise<number | null> {
  const types = await getPrisma().showType.findMany({ orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true, name: true } });
  return (types.find((type) => isUsualShowType(type.name)) ?? types[0])?.id ?? null;
}

/** Save a new show with the evidence the form named. */
export async function createShow(input: NewShowFields & { evidence: unknown }, getUser?: (roles: readonly Role[]) => Promise<CurrentUser>): Promise<NewShowResult> {
  const read = readNewShow(input);
  if (!read.ok) return { status: "blocked", messages: [read.error] };
  const showTypeId = await newShowTypeId();
  if (showTypeId === null) return { status: "blocked", messages: ["The show type list is empty: add a show type first."] };
  const orders = await ordersForNewShow(getPrisma(), read.span.start);
  const edits = newShowEdits(input, read.span, showTypeId, orders);
  const result = await saveAdminChanges({ edits, evidence: input.evidence }, getUser);
  // A new show changes no stored address, so the save never stops at a review: a preview here is a bug.
  if (result.status === "preview") throw new Error("A new show's save stopped at a review; nothing was saved.");
  if (result.status !== "saved") return result;
  const item = await getPrisma().changesetItem.findFirstOrThrow({
    where: { changesetId: result.changesetId, tableName: modelInfo("Show").table, action: "CREATE" },
    select: { recordId: true },
  });
  return { ...result, showId: item.recordId };
}
