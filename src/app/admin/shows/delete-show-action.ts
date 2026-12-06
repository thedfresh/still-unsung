"use server";

import { z } from "zod";
import { defineAction, type ActionResult } from "@/lib/actions";
import type { SaveResult } from "@/lib/data/changes/admin-save";
import { deleteShow, showDeletePlan, type ShowDeletePlan } from "@/lib/data/shows/delete-show";
import { AppError } from "@/lib/errors";
import { idSchema } from "@/lib/ids";
import { deleteShowInputSchema } from "@/lib/validation/shows";

const plan = defineAction({
  input: z.object({ showId: idSchema }),
  roles: ["ADMIN"],
  run: async (input) => {
    const found = await showDeletePlan(input.showId);
    if (!found) throw new AppError("not_found");
    return found;
  },
});

const remove = defineAction({
  input: deleteShowInputSchema,
  roles: ["ADMIN"],
  // The role is already checked: hand the same user on, so the save reads the request once.
  run: (input, user) => deleteShow(input, async () => user),
});

/** The review of a show's delete (HSA-393): what goes with it, or why it cannot go. Read-only; ADMIN only. */
export async function showDeletePlanAction(input: { showId: number }): Promise<ActionResult<ShowDeletePlan>> {
  return plan(input);
}

/** Delete a show with what hangs from it, through the shared save (HSA-393). ADMIN only. */
export async function deleteShowAction(input: { showId: number; rev: number; evidence: unknown }): Promise<ActionResult<SaveResult>> {
  return remove(input);
}
