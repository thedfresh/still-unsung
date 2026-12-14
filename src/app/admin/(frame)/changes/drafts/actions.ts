"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { defineAction } from "@/lib/actions";
import { discardDraft } from "@/lib/data/drafts";
import { draftRefSchema } from "@/lib/validation/drafts";

const drop = defineAction({
  input: draftRefSchema,
  roles: ["ADMIN"],
  run: async (ref, user) => {
    await discardDraft(user, ref);
    // The Changes count counts the kept drafts: read the admin frame again.
    revalidatePath("/admin", "layout");
  },
});

/** Discard one kept draft from the Drafts tab (HSA-438). The record itself is not touched. */
export async function discardKeptDraftAction(formData: FormData): Promise<void> {
  await drop(formData);
  redirect("/admin/changes/drafts");
}
