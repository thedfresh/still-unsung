"use server";

import { z } from "zod";
import { defineAction, type ActionResult } from "@/lib/actions";
import type { SaveResult } from "@/lib/data/changes/admin-save";
import { promotionForm, savePromotion, type PromotionForm } from "@/lib/data/lyrics/promote";
import { idSchema } from "@/lib/ids";
import { promoteInputSchema, type PromoteVariantsInput } from "@/lib/validation/lyrics";

const read = defineAction({
  input: z.object({ variantIds: z.array(idSchema).min(1).max(50) }),
  roles: ["ADMIN"],
  run: (input) => promotionForm(input.variantIds),
});

const save = defineAction({
  input: promoteInputSchema,
  roles: ["ADMIN"],
  // The role is already checked: hand the same user on, so the save reads the request once.
  run: (input, user) => savePromotion(input, async () => user),
});

/** Step 2 of "Make a version from these…": the new version, filled from the ticked variants (HSA-376). Read-only; ADMIN only. */
export async function promotionFormAction(input: { variantIds: number[] }): Promise<ActionResult<PromotionForm>> {
  return read(input);
}

/** Save a promotion through the shared save, as its own change with one Undo (HSA-376). ADMIN only. */
export async function promoteVariantsAction(input: PromoteVariantsInput): Promise<ActionResult<SaveResult>> {
  return save(input);
}
