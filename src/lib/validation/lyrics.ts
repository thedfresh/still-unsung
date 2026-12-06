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

const id = z.number().int().positive();
/** A record ID as the key of an object ("12"). */
const idKey = z.string().regex(/^[1-9]\d{0,9}$/, "Key each entry by a record ID.");

/** What happens to one partial row of a promotion: "leave", or a move with a rendition for each passage the plan names. */
export const rowChoiceSchema = z.union([
  z.literal("leave"),
  z.object({ move: z.literal(true), renditions: z.array(z.object({ passageId: id, description: z.string().max(2000) }).strict()).max(50) }).strict(),
]);

/**
 * A promotion of variants into a new version (HSA-375, HSA-376): the MCP `preview_action`
 * `promote_variants` and the lyric page's promote flow send the same fields. The builder checks the rest.
 */
export const promoteFields = {
  variantIds: z.array(id).min(1).max(50),
  version: z
    .object({
      name: z.string().max(300),
      displayName: z.string().max(300).optional(),
      recordings: z.array(z.object({ recordingId: id, place: z.string().max(500).optional() }).strict()).max(50).optional(),
      standard: z.boolean().optional(),
    })
    .strict(),
  words: z.record(idKey, z.string().max(10_000)).optional(),
  choices: z.record(idKey, rowChoiceSchema).optional(),
  /** The full and partial rows the curator reviewed, by segment ID; the save is refused when they differ. */
  reviewed: z.object({ full: z.array(id).max(5000), partial: z.array(id).max(5000) }).strict().optional(),
};

/** The lyric page's promotion, sent to its Server Action with the evidence (HSA-376). */
export const promoteInputSchema = z.object({ ...promoteFields, evidence: z.unknown() }).strict();

export type PromoteVariantsInput = z.infer<typeof promoteInputSchema>;
