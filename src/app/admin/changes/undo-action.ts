"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { defineAction } from "@/lib/actions";
import { undoAsAdmin } from "@/lib/data/changes/undo";
import { idSchema } from "@/lib/ids";

const undo = defineAction({
  input: z.object({ changesetId: idSchema }),
  roles: ["ADMIN"],
  run: (input, user) => undoAsAdmin(user.id, input.changesetId),
});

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
