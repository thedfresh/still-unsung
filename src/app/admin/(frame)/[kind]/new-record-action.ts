"use server";

import { defineAction, type ActionResult } from "@/lib/actions";
import { createListRecord, type NewRecordInput, type NewRecordResult } from "@/lib/data/records/new-record";
import { newRecordInputSchema } from "@/lib/validation/admin";

const create = defineAction({
  input: newRecordInputSchema,
  roles: ["ADMIN"],
  // The role is already checked: hand the same user on, so the save reads the request once.
  run: (input, user) => createListRecord(input, async () => user),
});

/** Make a new record from its admin list page (HSA-401), through the shared save. ADMIN only. */
export async function createRecordAction(input: NewRecordInput): Promise<ActionResult<NewRecordResult>> {
  return create(input);
}
