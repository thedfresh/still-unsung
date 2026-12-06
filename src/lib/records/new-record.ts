import type { Edit } from "@/lib/changes/draft-change";
import { newPersonEdit } from "@/lib/people/new-person";
import { NEW_RECORD_ID, newRecordEdits, typedName } from "./new-records";

/**
 * A new record made from its admin list page (HSA-401): a song, a person, a band, a place or a
 * source, before any show uses it. The form asks only for what the kind needs to exist, a name or
 * a title. The edits are the ones the other editors already send, so every path makes the same
 * record:
 *
 * - a person: `newPersonEdit` (item 152; the save makes the key from the name);
 * - a place or a band: `newRecordEdits` (HSA-335; a place is a `Place` with one `PlaceName`);
 * - a song: a `Work` with its title and the usual work kind;
 * - a source: a `Source` with its title (the save makes the key from the title, as for a
 *   person). It has no Zotero link: an album, for example. An agent's `create Source` with the
 *   same title sends the same edit.
 *
 * The public mark is left out, so each record takes the schema's default for a new record. Pure:
 * no database, no React.
 */

export const NEW_RECORD_KINDS = ["work", "person", "band", "place", "source"] as const;
export type NewRecordKindName = (typeof NEW_RECORD_KINDS)[number];

/** The record type of each kind: the created item of this type is the record the editor opens. */
export const NEW_RECORD_TYPE: Record<NewRecordKindName, "Work" | "Person" | "Band" | "Place" | "Source"> = {
  work: "Work",
  person: "Person",
  band: "Band",
  place: "Place",
  source: "Source",
};

/** The `ref` of a new song and a new source in their save. */
const REFS = { work: "new-work", source: "new-source" } as const;

/** The longest name or title the form takes. */
export const NEW_NAME_MAX = 300;

/** What the form asks for: a song and a source have a title, the others a name. */
export const NEW_NAME_FIELD: Record<NewRecordKindName, "name" | "title"> = { work: "title", person: "name", band: "name", place: "name", source: "title" };

/** The typed name, or what is wrong with it, in words for the form. */
export function readNewName(kind: NewRecordKindName, text: string): { ok: true; name: string } | { ok: false; error: string } {
  const field = NEW_NAME_FIELD[kind];
  const name = typedName(text);
  if (name === "") return { ok: false, error: `Give the ${field}.` };
  if (name.length > NEW_NAME_MAX) return { ok: false, error: `Give a ${field} of at most ${NEW_NAME_MAX} characters.` };
  return { ok: true, name };
}

/**
 * The create edits of a new record of this kind, for the shared save. `workKindId` is the usual
 * work kind; only a song needs it.
 */
export function newListRecordEdits(kind: NewRecordKindName, name: string, workKindId: number | null): Edit[] {
  if (kind === "person") return [newPersonEdit({ id: NEW_RECORD_ID, label: name })];
  if (kind === "place" || kind === "band") return newRecordEdits(kind, name);
  if (kind === "source") return [{ op: "create", type: "Source", ref: REFS.source, fields: { title: name } }];
  if (workKindId === null) throw new Error("A new song needs a work kind.");
  return [{ op: "create", type: "Work", ref: REFS.work, fields: { title: name, workKindId } }];
}
