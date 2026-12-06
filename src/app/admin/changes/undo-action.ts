"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { defineAction, type ActionResult } from "@/lib/actions";
import { dryRunUndo, undoAsAdmin, type UndoResult } from "@/lib/data/changes/undo";
import { idSchema } from "@/lib/ids";

const undo = defineAction({
  input: z.object({ changesetId: idSchema }),
  roles: ["ADMIN"],
  run: (input, user) => undoAsAdmin(user, input.changesetId),
});

const check = defineAction({
  input: z.object({ changesetId: idSchema }),
  roles: ["ADMIN"],
  run: async (input, user) => (await dryRunUndo(user, input.changesetId)).messages,
});

/**
 * Whether one change can be undone now, for an editor's list of recent changes: a trial run of
 * the one undo function, rolled back. Returns the reasons it is refused; none means it can be.
 */
export async function checkUndoAction(input: { changesetId: number }): Promise<ActionResult<string[]>> {
  return check(input);
}

/**
 * Undo one change in place, for the show editor's History tab (HSA-357): the same undo as the
 * confirm page, with no redirect. The tab reads its list again afterwards.
 */
export async function undoInPlaceAction(input: { changesetId: number }): Promise<ActionResult<UndoResult>> {
  return undo(input);
}

/**
 * Undo one change after the confirm page. A refusal sends the admin back to the confirm page,
 * which shows the reason; success goes to the Changes page, where the undo is the newest line.
 */
export async function undoChangeAction(formData: FormData): Promise<void> {
  const result = await undo(formData);
  const id = formData.get("changesetId");
  if (result.ok && result.data.status === "undone") redirect("/admin/changes");
  redirect(typeof id === "string" && /^[1-9][0-9]*$/.test(id) ? `/admin/changes/${id}/undo` : "/admin/changes");
}
