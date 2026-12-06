import { z } from "zod";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { Tx } from "@/lib/data/changes/rows";
import type { RawEdit } from "@/lib/data/compound/delete";
import { promoteVariants, promoteVariantsEdits, relabelEdits, renditionToVariantEdits, type PromoteInput, type Promotion } from "@/lib/data/compound/lyrics";
import { switchPlaceNameEdits } from "@/lib/data/compound/place-names";
import { joinSetsEdits, moveSegmentEdits, splitSetEdits } from "@/lib/data/compound/moves";

/**
 * The compound actions as one input, for a caller that names an action (the MCP `preview_action`
 * tool). Each builds a list of edits for the shared save; nothing here writes. The merge is not in
 * the list: only the admin merges (item 40).
 */
const id = z.number().int().positive();
/** A record ID as the key of an object ("12"). */
const idKey = z.string().regex(/^[1-9]\d{0,9}$/, "Key each entry by a record ID.");
/** What happens to one partial row of a promotion. */
const rowChoice = z.union([
  z.literal("leave"),
  z.object({ move: z.literal(true), renditions: z.array(z.object({ passageId: id, description: z.string().max(2000) }).strict()).max(50) }).strict(),
]);

export const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("delete_with_parts"), type: z.string().min(1).max(60), id, rev: id.optional() }).strict(),
  z
    .object({ action: z.literal("move_segments"), segmentIds: z.array(id).min(1).max(200), setId: id, before: id.optional(), after: id.optional() })
    .strict(),
  z.object({ action: z.literal("split_set"), setId: id, beforeSegmentId: id }).strict(),
  z.object({ action: z.literal("join_sets"), setId: id }).strict(),
  z.object({ action: z.literal("switch_place_name"), showIds: z.array(id).min(1).max(500), placeNameId: id }).strict(),
  z.object({ action: z.literal("relabel_passages"), workId: id }).strict(),
  z
    .object({
      action: z.literal("promote_variants"),
      variantIds: z.array(id).min(1).max(50),
      version: z
        .object({
          name: z.string().max(300),
          displayName: z.string().max(300).optional(),
          recordings: z.array(z.object({ recordingId: id, place: z.string().max(500).optional() }).strict()).max(50).optional(),
        })
        .strict(),
      words: z.record(idKey, z.string().max(10_000)).optional(),
      choices: z.record(idKey, rowChoice).optional(),
    })
    .strict(),
  z
    .object({
      action: z.literal("rendition_to_variant"),
      renditionId: id,
      name: z.string().max(300).optional(),
      versionId: id.optional(),
      existingVariantId: id.optional(),
      description: z.string().max(2000).optional(),
    })
    .strict(),
]);

export type CompoundAction = z.infer<typeof actionSchema>;

/** The edits that one compound action makes, built from what the database holds now. */
export async function buildAction(tx: Tx, action: CompoundAction): Promise<RawEdit[]> {
  switch (action.action) {
    case "delete_with_parts":
      // One delete that asks for its parts: the preview expands it, and counts it as one edit for the cap.
      return [{ op: "delete", type: action.type, id: action.id, ...(action.rev === undefined ? {} : { rev: action.rev }), withParts: true }];
    case "move_segments": {
      if (action.before !== undefined && action.after !== undefined) throw new AppError("invalid_input", "Use before or after, not both.");
      const to = action.before !== undefined ? { setId: action.setId, at: "before" as const, target: action.before } : action.after !== undefined ? { setId: action.setId, at: "after" as const, target: action.after } : { setId: action.setId, at: "end" as const };
      return moveSegmentEdits(tx, action.segmentIds, to);
    }
    case "split_set":
      return splitSetEdits(tx, action.setId, action.beforeSegmentId);
    case "join_sets":
      return joinSetsEdits(tx, action.setId);
    case "switch_place_name":
      return switchPlaceNameEdits(tx, action.showIds, action.placeNameId);
    case "relabel_passages":
      return relabelEdits(tx, action.workId);
    case "promote_variants":
      return promoteVariantsEdits(tx, promoteInputOf(action));
    case "rendition_to_variant":
      return renditionToVariantEdits(tx, action.renditionId, { name: action.name, versionId: action.versionId, existingVariantId: action.existingVariantId, description: action.description });
  }
}

type PromoteAction = Extract<CompoundAction, { action: "promote_variants" }>;

const promoteInputOf = (action: PromoteAction): PromoteInput => ({ variantIds: action.variantIds, version: action.version, words: action.words, choices: action.choices });

/** A promotion's plan with its edits, for the MCP tool's readout. Reads outside any open transaction. */
export const buildPromotion = (action: PromoteAction): Promise<Promotion> => promoteVariants(getPrisma() as unknown as Tx, promoteInputOf(action));

/** Read the database for one action, outside any open transaction. */
export const buildActionEdits = (action: CompoundAction): Promise<RawEdit[]> => buildAction(getPrisma() as unknown as Tx, action);
