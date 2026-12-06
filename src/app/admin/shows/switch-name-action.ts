"use server";

import { z } from "zod";
import { defineAction, type ActionResult } from "@/lib/actions";
import type { SaveResult } from "@/lib/data/changes/admin-save";
import { switchShowNames } from "@/lib/data/places/switch-name";
import { idSchema } from "@/lib/ids";

const switchNames = defineAction({
  input: z.object({ showIds: z.array(idSchema).min(1).max(500), placeNameId: idSchema, evidence: z.unknown() }),
  roles: ["ADMIN"],
  // The role is already checked: hand the same user on, so the save reads the request once.
  run: (input, user) => switchShowNames(input, async () => user),
});

/** Switch ticked shows to another name of their place, through the shared save (HSA-245). ADMIN only. */
export async function switchShowNamesAction(input: { showIds: number[]; placeNameId: number; evidence: unknown }): Promise<ActionResult<SaveResult>> {
  return switchNames(input);
}
