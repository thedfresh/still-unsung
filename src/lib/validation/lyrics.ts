import { z } from "zod";
import { idSchema } from "@/lib/ids";

/** The lyric page's "Make a variant" form, sent to its Server Action (HSA-374). The builder checks the rest. */
export const renditionVariantInputSchema = z
  .object({
    renditionId: idSchema,
    name: z.string().max(300).optional(),
    versionId: idSchema.optional(),
    existingVariantId: idSchema.optional(),
    description: z.string().max(2000).optional(),
    evidence: z.unknown(),
  })
  .strict();

export type RenditionVariantInput = z.infer<typeof renditionVariantInputSchema>;
