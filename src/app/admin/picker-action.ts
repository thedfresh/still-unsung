"use server";

import { z } from "zod";
import { defineAction, type ActionResult } from "@/lib/actions";
import { PICKER_KINDS, searchPicker, type PickerChoice, type PickerKind } from "@/lib/data/picker";
import { searchWorkSuggestions, type WorkSuggestion } from "@/lib/data/work-suggestions";

const search = defineAction({
  input: z.object({ kind: z.enum(PICKER_KINDS), q: z.string().max(100) }),
  roles: ["ADMIN"],
  run: (input) => searchPicker(input.kind, input.q),
});

/** The Server Action behind the record pickers of the admin editors. Read-only; ADMIN only. */
export async function searchPickerAction(input: { kind: PickerKind; q: string }): Promise<ActionResult<PickerChoice[]>> {
  return search(input);
}

const searchWorks = defineAction({
  input: z.object({ q: z.string().max(100) }),
  roles: ["ADMIN"],
  run: (input) => searchWorkSuggestions(input.q),
});

/** The suggestions under the title field of a setlist row. Read-only; ADMIN only. */
export async function searchWorkSuggestionsAction(input: { q: string }): Promise<ActionResult<WorkSuggestion[]>> {
  return searchWorks(input);
}
