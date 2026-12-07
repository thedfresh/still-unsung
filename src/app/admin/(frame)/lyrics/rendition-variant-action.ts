"use server";

import { z } from "zod";
import { defineAction, type ActionResult } from "@/lib/actions";
import type { SaveResult } from "@/lib/data/changes/admin-save";
import { convertRendition, renditionVariantForm, type RenditionVariantForm } from "@/lib/data/lyrics/rendition-variant";
import { AppError } from "@/lib/errors";
import { idSchema } from "@/lib/ids";
import { renditionVariantInputSchema, type RenditionVariantInput } from "@/lib/validation/lyrics";

const read = defineAction({
  input: z.object({ renditionId: idSchema }),
  roles: ["ADMIN"],
  run: async (input) => {
    const found = await renditionVariantForm(input.renditionId);
    if (!found) throw new AppError("not_found");
    return found;
  },
});

const convert = defineAction({
  input: renditionVariantInputSchema,
  roles: ["ADMIN"],
  // The role is already checked: hand the same user on, so the save reads the request once.
  run: (input, user) => convertRendition(input, async () => user),
});

/** The "Make a variant" form of a rendition, filled in from it (HSA-374). Read-only; ADMIN only. */
export async function renditionVariantFormAction(input: { renditionId: number }): Promise<ActionResult<RenditionVariantForm>> {
  return read(input);
}

/** Turn a rendition into a variant through the shared save (HSA-374). ADMIN only. */
export async function renditionToVariantAction(input: RenditionVariantInput): Promise<ActionResult<SaveResult>> {
  return convert(input);
}
