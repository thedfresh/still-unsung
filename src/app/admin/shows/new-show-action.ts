"use server";

import { defineAction, type ActionResult } from "@/lib/actions";
import { createShow, type NewShowResult } from "@/lib/data/shows/new-show";
import type { NewShowFields } from "@/lib/shows/new-show";
import { newShowInputSchema } from "@/lib/validation/shows";

const create = defineAction({
  input: newShowInputSchema,
  roles: ["ADMIN"],
  // The role is already checked: hand the same user on, so the save reads the request once.
  run: (input, user) => createShow(input, async () => user),
});

/** Make a new show from the admin show list (HSA-347), through the shared save. ADMIN only. */
export async function createShowAction(input: NewShowFields & { evidence: unknown }): Promise<ActionResult<NewShowResult>> {
  return create(input);
}
