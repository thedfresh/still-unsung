"use server";

import { z } from "zod";
import { defineAction, type ActionResult } from "@/lib/actions";
import { idSchema } from "@/lib/ids";
import { PICKER_KINDS, searchPicker, workPassages, workVersions, type PickerChoice, type PickerKind } from "@/lib/data/picker";
import type { EditPassage, EditVersion } from "@/lib/shows/edit-types";
import { searchWorkSuggestions, type WorkSuggestion } from "@/lib/data/work-suggestions";
import { findNotes } from "@/lib/data/shows/note-search";
import type { FoundNote } from "@/lib/records/record-panel";

const search = defineAction({
  input: z.object({ kind: z.enum(PICKER_KINDS), q: z.string().max(100) }),
  roles: ["ADMIN"],
  run: (input) => searchPicker(input.kind, input.q),
});

/** The Server Action behind the record pickers of the admin editors. Read-only; ADMIN only. */
export async function searchPickerAction(input: { kind: PickerKind; q: string }): Promise<ActionResult<PickerChoice[]>> {
  return search(input);
}

const versions = defineAction({
  input: z.object({ workIds: z.array(idSchema).max(3) }),
  roles: ["ADMIN"],
  run: (input) => workVersions(input.workIds),
});

/** The versions of a segment's works (its work, and where its words and tune come from). Read-only; ADMIN only. */
export async function workVersionsAction(input: { workIds: number[] }): Promise<ActionResult<EditVersion[]>> {
  return versions(input);
}

const passages = defineAction({
  input: z.object({ workId: idSchema }),
  roles: ["ADMIN"],
  run: (input) => workPassages(input.workId),
});

/** The passages of a row's work, for a singer's scope (HSA-353). Read-only; ADMIN only. */
export async function workPassagesAction(input: { workId: number }): Promise<ActionResult<EditPassage[]>> {
  return passages(input);
}

const notes = defineAction({
  input: z.object({ q: z.string().max(100), showId: idSchema }),
  roles: ["ADMIN"],
  run: (input) => findNotes(input.q, input.showId),
});

/** The stored notes whose text holds the typed text, for "Attach a note from elsewhere" (HSA-358). Read-only; ADMIN only. */
export async function findNotesAction(input: { q: string; showId: number }): Promise<ActionResult<FoundNote[]>> {
  return notes(input);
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
