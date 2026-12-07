"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { defineAction, type ActionResult } from "@/lib/actions";
import { discardDraft, saveDraft } from "@/lib/data/drafts";
import { draftRefSchema, type DraftRef } from "@/lib/validation/drafts";

const keep = defineAction({
  input: z.object({ ref: draftRefSchema, body: z.unknown() }),
  roles: ["ADMIN"],
  run: (input, user) => saveDraft(user, input.ref, input.body),
});

const drop = defineAction({
  input: z.object({ ref: draftRefSchema }),
  roles: ["ADMIN"],
  run: async (input, user) => {
    await discardDraft(user, input.ref);
    // The rail badge counts the kept drafts: read the admin frame again. Keeping a draft does not,
    // because an editor keeps often; the badge follows at the next page load.
    revalidatePath("/admin", "layout");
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
