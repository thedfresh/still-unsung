"use server";

import { defineAction, type ActionResult } from "@/lib/actions";
import type { SaveResult } from "@/lib/data/changes/admin-save";
import { mergeRecord, recordMergePlan, type RecordMergePlan } from "@/lib/data/records/merge-record";
import { AppError } from "@/lib/errors";
import { idSchema } from "@/lib/ids";
import { editorRecordInput, editorSaveInput } from "./editor-record-input";

/** The record that stays: another of the same type. */
const keep = { survivorId: idSchema };

const review = defineAction({
  input: editorRecordInput.extend(keep),
  roles: ["ADMIN"],
  run: async ({ type, id, survivorId }) => (await recordMergePlan(type, id, survivorId)) ?? Promise.reject(new AppError("not_found")),
});

const merge = defineAction({
  input: editorSaveInput.extend(keep),
  roles: ["ADMIN"],
  // The role is already checked: hand the same user on, so the save reads the request once.
  run: (input, user) => mergeRecord(input, async () => user),
});

/** The review of a merge (HSA-403): what moves to the record to keep, or why it cannot. Read-only; ADMIN only. */
export async function recordMergePlanAction(input: { type: string; id: number; survivorId: number }): Promise<ActionResult<RecordMergePlan>> {
  return review(input);
}

/** Merge a work, person, band, place or source into another of its kind, through the shared save (HSA-403). ADMIN only. The MCP tools have no merge. */
export async function mergeRecordAction(input: { type: string; id: number; rev: number; survivorId: number; evidence: unknown }): Promise<ActionResult<SaveResult>> {
  return merge(input);
}
