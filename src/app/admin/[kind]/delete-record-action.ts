"use server";

import { z } from "zod";
import { defineAction, type ActionResult } from "@/lib/actions";
import type { SaveResult } from "@/lib/data/changes/admin-save";
import { DELETE_WITH_PARTS_TYPES } from "@/lib/data/compound/record-uses";
import { deleteRecord, recordDeletePlan, type RecordDeletePlan } from "@/lib/data/records/delete-record";
import { AppError } from "@/lib/errors";
import { idSchema } from "@/lib/ids";

const typeSchema = z.string().refine((type) => DELETE_WITH_PARTS_TYPES.includes(type));

const plan = defineAction({
  input: z.object({ type: typeSchema, id: idSchema }),
  roles: ["ADMIN"],
  run: async (input) => {
    const found = await recordDeletePlan(input.type, input.id);
    if (!found) throw new AppError("not_found");
    return found;
  },
});

const remove = defineAction({
  input: z.object({ type: typeSchema, id: idSchema, rev: z.number().int().min(1), evidence: z.unknown() }),
  roles: ["ADMIN"],
  // The role is already checked: hand the same user on, so the save reads the request once.
  run: (input, user) => deleteRecord(input, async () => user),
});

/** The review of a record's delete (HSA-402): what goes with it, or what blocks it. Read-only; ADMIN only. */
export async function recordDeletePlanAction(input: { type: string; id: number }): Promise<ActionResult<RecordDeletePlan>> {
  return plan(input);
}

/** Delete a work, person, band, place or source with what hangs from it, through the shared save (HSA-402). ADMIN only. */
export async function deleteRecordAction(input: { type: string; id: number; rev: number; evidence: unknown }): Promise<ActionResult<SaveResult>> {
  return remove(input);
}
