"use server";

import { z } from "zod";
import { defineAction, type ActionResult } from "@/lib/actions";
import { createGuidePage, type NewGuidePageResult } from "@/lib/data/guide-page-create";
import type { NewGuidePageInput } from "@/lib/guide-pages/edits";

const create = defineAction({
  input: z.object({ title: z.string().max(1000), slug: z.string().max(200), evidence: z.unknown() }),
  roles: ["ADMIN"],
  // The role is already checked: hand the same user on, so the save reads the request once.
  run: (input, user) => createGuidePage(input, async () => user),
});

/** Make a new guide page from the admin list (HSA-629), through the shared save. ADMIN only. */
export async function createGuidePageAction(input: NewGuidePageInput): Promise<ActionResult<NewGuidePageResult>> {
  return create(input);
}
