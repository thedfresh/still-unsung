"use server";

import { z } from "zod";
import { defineAction, type ActionResult } from "@/lib/actions";
import { AppError } from "@/lib/errors";
import { AUTHOR_FILTERS, type AuthorFilter } from "@/lib/changes/authors";
import { HISTORY_PAGE, showHistory, type HistoryPage } from "@/lib/data/shows/edit-history";
import { idSchema } from "@/lib/ids";

const history = defineAction({
  input: z.object({ showId: idSchema, who: z.enum(AUTHOR_FILTERS), recordId: idSchema.nullable(), offset: z.number().int().min(0).max(100_000) }),
  roles: ["ADMIN"],
  run: async (input, user) => {
    const page = await showHistory(input.showId, user.id, { ...input, limit: HISTORY_PAGE });
    if (!page) throw new AppError("not_found");
    return page;
  },
});

/** One page of the show editor's History tab (HSA-357). Read-only; ADMIN only. */
export async function showHistoryAction(input: { showId: number; who: AuthorFilter; recordId: number | null; offset: number }): Promise<ActionResult<HistoryPage>> {
  return history(input);
}
