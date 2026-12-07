"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { defineAction, type ActionResult } from "@/lib/actions";
import { discardDraft, saveDraft } from "@/lib/data/drafts";
import { draftRefSchema, type DraftRef } from "@/lib/validation/drafts";

const keep = defineAction({
  input: z.object({ ref: draftRefSchema, body: z.unknown() }),
  roles: ["ADMIN"],
  run: async (input, user) => {
    // The rail badge counts the kept drafts. Read the admin frame again only when this keep made
    // the draft (0 to 1): an editor keeps often, and the frame holds heavy pages.
    if (await saveDraft(user, input.ref, input.body)) revalidatePath("/admin", "layout");
  },
});

const drop = defineAction({
  input: z.object({ ref: draftRefSchema }),
  roles: ["ADMIN"],
  run: async (input, user) => {
    // Read the admin frame again only when a draft was removed: the editor also discards when
    // there is nothing kept, and that must not refetch pages.
    if (await discardDraft(user, input.ref)) revalidatePath("/admin", "layout");
  },
});

/** Keep the editor's draft on the server (architecture 3.8). */
export async function saveDraftAction(input: { ref: DraftRef; body: unknown }): Promise<ActionResult<void>> {
  return keep(input);
}

/** Clear the editor's draft. */
export async function discardDraftAction(input: { ref: DraftRef }): Promise<ActionResult<void>> {
  return drop(input);
}
