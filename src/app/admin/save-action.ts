"use server";

import { z } from "zod";
import { defineAction, type ActionResult } from "@/lib/actions";
import { applyAdminPreview, previewAdminChanges, saveAdminChanges, type ReviewResult, type SaveInput, type SaveResult } from "@/lib/data/changes/admin-save";
import { discardPreview } from "@/lib/data/changes/apply";
import { idSchema } from "@/lib/ids";
import { draftRefSchema, type DraftRef } from "@/lib/validation/drafts";

const saveInput = z.object({
  edits: z.array(z.unknown()),
  evidence: z.unknown(),
  isPublic: z.boolean().optional(),
  draft: draftRefSchema.optional(),
  remainder: z.unknown().optional(),
});

const save = defineAction({
  input: saveInput,
  roles: ["ADMIN"],
  // The role is already checked: hand the same user on, so the save reads the request once.
  run: (input, user) => saveAdminChanges(input, async () => user),
});

const preview = defineAction({
  input: saveInput,
  roles: ["ADMIN"],
  run: (input, user) => previewAdminChanges(input, async () => user),
});

const apply = defineAction({
  input: z.object({ token: z.string().min(1).max(200), draft: draftRefSchema.optional(), remainder: z.unknown().optional() }),
  roles: ["ADMIN"],
  run: (input, user) => applyAdminPreview(input, async () => user),
});

const drop = defineAction({
  input: z.object({ changesetId: idSchema }),
  roles: ["ADMIN"],
  run: (input, user) => discardPreview(user, input.changesetId),
});

/** The one Server Action every admin edit screen calls to save (docs/CONVENTIONS.md, section 12). */
export async function saveAdminChangesAction(input: SaveInput): Promise<ActionResult<SaveResult>> {
  return save(input);
}

/** The review step: the server's preview of the draft's edits. Nothing is saved yet. */
export async function previewAdminChangesAction(input: SaveInput): Promise<ActionResult<ReviewResult>> {
  return preview(input);
}

/** Apply the preview the review step showed. A good save clears the draft. */
export async function applyAdminPreviewAction(input: { token: string; draft?: DraftRef; remainder?: unknown }): Promise<ActionResult<SaveResult>> {
  return apply(input);
}

/** Drop a review step's preview that the editor left: back to editing, or other ticks. */
export async function dropAdminPreviewAction(input: { changesetId: number }): Promise<ActionResult<void>> {
  return drop(input);
}
