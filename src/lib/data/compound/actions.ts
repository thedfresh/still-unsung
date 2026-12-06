import { z } from "zod";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { Tx } from "@/lib/data/changes/rows";
import type { RawEdit } from "@/lib/data/compound/delete";
import { relabelEdits } from "@/lib/data/compound/lyrics";
import { joinSetsEdits, moveSegmentEdits, splitSetEdits } from "@/lib/data/compound/moves";

/**
 * The compound actions as one input, for a caller that names an action (the MCP `preview_action`
 * tool). Each builds a list of edits for the shared save; nothing here writes. The merge is not in
 * the list: only the admin merges (item 40).
 */
const id = z.number().int().positive();

export const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("delete_with_parts"), type: z.string().min(1).max(60), id, rev: id.optional() }).strict(),
  z
    .object({ action: z.literal("move_segments"), segmentIds: z.array(id).min(1).max(200), setId: id, before: id.optional(), after: id.optional() })
    .strict(),
  z.object({ action: z.literal("split_set"), setId: id, beforeSegmentId: id }).strict(),
  z.object({ action: z.literal("join_sets"), setId: id }).strict(),
  z.object({ action: z.literal("relabel_passages"), workId: id }).strict(),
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
    case "relabel_passages":
      return relabelEdits(tx, action.workId);
  }
}

/** Read the database for one action, outside any open transaction. */
export const buildActionEdits = (action: CompoundAction): Promise<RawEdit[]> => buildAction(getPrisma() as unknown as Tx, action);
