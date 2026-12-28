"use server";

import { z } from "zod";
import { defineAction, type ActionResult } from "@/lib/actions";
import { idSchema } from "@/lib/ids";
import { PICKER_KINDS, searchPicker, sourceExists, versionLyrics, workPassages, workVersions, type PickerChoice, type PickerKind } from "@/lib/data/picker";
import type { EditVersion, EditVersionLyrics, EditWorkPassages } from "@/lib/shows/edit-types";
import { searchWorkSuggestions, type WorkSuggestion } from "@/lib/data/work-suggestions";
import { findNotes } from "@/lib/data/shows/note-search";
import { listenChoice, searchRecordings, type RecordingChoice } from "@/lib/data/recording-search";
import type { FoundNote } from "@/lib/records/record-panel";
import { linkSuggestions, unmatchedLinks } from "@/lib/data/text";
import type { LinkSuggestion } from "@/lib/records/wikilink-text";
import { adminSearch, type AdminSearchGroup } from "@/lib/data/search";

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

/** The passages of a row's work, for a singer's scope (HSA-353) and the passages covered, with its motifs' labels (HSA-394). Read-only; ADMIN only. */
export async function workPassagesAction(input: { workId: number }): Promise<ActionResult<EditWorkPassages>> {
  return passages(input);
}

const variants = defineAction({
  input: z.object({ versionId: idSchema }),
  roles: ["ADMIN"],
  run: (input) => versionLyrics(input.versionId),
});

/** The variants of a row's words version, and the passage at each of its places (HSA-372). Read-only; ADMIN only. */
export async function versionVariantsAction(input: { versionId: number }): Promise<ActionResult<EditVersionLyrics>> {
  return variants(input);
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

const notesOfRecord = defineAction({
  input: z.object({ q: z.string().max(100) }),
  roles: ["ADMIN"],
  run: (input) => findNotes(input.q),
});

/** The same search for a record editor, which has no show to leave out (HSA-454). Read-only; ADMIN only. */
export async function findNotesForRecordAction(input: { q: string }): Promise<ActionResult<FoundNote[]>> {
  return notesOfRecord(input);
}

const recordings = defineAction({
  input: z.object({ q: z.string().max(20) }),
  roles: ["ADMIN"],
  run: (input) => searchRecordings(input.q),
});

/** The recordings of the shows on a date (`1978`, `1978-05` or `1978-05-23`), for a cite form off the show editor (HSA-454). Read-only; ADMIN only. */
export async function searchRecordingsAction(input: { q: string }): Promise<ActionResult<RecordingChoice[]>> {
  return recordings(input);
}

const listen = defineAction({
  input: z.object({ recordingId: idSchema }),
  roles: ["ADMIN"],
  run: (input) => listenChoice(input.recordingId),
});

/** How a guide's Listen block names a picked recording; null when it cannot be played (HSA-57). Read-only; ADMIN only. */
export async function listenChoiceAction(input: { recordingId: number }): Promise<ActionResult<{ show: string; item: string } | null>> {
  return listen(input);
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

const sourceStored = defineAction({
  input: z.object({ sourceId: idSchema }),
  roles: ["ADMIN"],
  run: (input) => sourceExists(input.sourceId),
});

/** Whether the source in hand is still stored, checked before a one-click cite (HSA-501). Read-only; ADMIN only. */
export async function sourceExistsAction(input: { sourceId: number }): Promise<ActionResult<boolean>> {
  return sourceStored(input);
}

const linkSuggest = defineAction({
  input: z.object({ q: z.string().max(100) }),
  roles: ["ADMIN"],
  run: (input) => linkSuggestions(input.q),
});

/** The records a `[[` can name for the typed words, each with its wikilink (HSA-505). Read-only; ADMIN only. */
export async function linkSuggestionsAction(input: { q: string }): Promise<ActionResult<LinkSuggestion[]>> {
  return linkSuggest(input);
}

const archiveSearch = defineAction({
  input: z.object({ q: z.string().max(100) }),
  roles: ["ADMIN"],
  run: (input) => adminSearch(input.q),
});

/** The matches under the top bar's search box, grouped by kind, each with its admin page (HSA-526). Read-only; ADMIN only. */
export async function adminSearchAction(input: { q: string }): Promise<ActionResult<AdminSearchGroup[]>> {
  return archiveSearch(input);
}

const linkCheck = defineAction({
  // The most text the check reads: a long page text or note, not a whole book.
  input: z.object({ text: z.string().max(200_000) }),
  roles: ["ADMIN"],
  run: (input) => unmatchedLinks(input.text),
});

/** The wikilinks of a text that match no record, as the public page reads them (HSA-505). Read-only; ADMIN only. */
export async function unmatchedLinksAction(input: { text: string }): Promise<ActionResult<string[]>> {
  return linkCheck(input);
}
