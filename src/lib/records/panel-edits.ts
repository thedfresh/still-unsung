import { citationChanges } from "@/lib/citations/cite";
import { publicMarkField } from "@/lib/data/visibility/filters";
import type { Edit } from "@/lib/changes/draft-change";
import type { CitationRow, ExternalIdRow, NoteRow, PanelDraft } from "./edit-types";
import { orNull, rowEdits } from "./edit-values";
import { noteStepEdits, noteText, type NoteStep } from "./note-edits";

/**
 * The edits of the parts of the shared panel that a record's parts use: notes and citations of a
 * place's name or a band's member, and outside IDs. The panel of a whole record builds its edits
 * in `record-edits.ts`. The page text and the public mark are fields of the record itself:
 * `panelValues` gives them. Pure: no database, no React.
 */

/** The panel's two fields of the record's own row, as the shared save names them. */
export const panelValues = (fields: PanelDraft["fields"]) => ({ pageText: orNull(fields.pageText), ...publicMarkField(fields.publicMark) });

/** A note is attached by its own row. A note that no other record uses is deleted with its attachment. */
const noteStep = (note: NoteRow): NoteStep => ({ key: note.key, noteId: note.id, noteRev: note.rev, attachmentId: note.attachmentId, body: note.body, publicMark: note.publicMark, removed: note.removed });

/** The edits of the notes of a part of a record that has its own (a place's name). */
export function noteEdits(recordId: number, base: { notes: NoteRow[] }, draft: { notes: NoteRow[] }, problems: string[]): Edit[] {
  const baseOf = new Map(base.notes.map((note) => [note.key, note]));
  return draft.notes.flatMap((note) => {
    const old = baseOf.get(note.key);
    if (!note.removed && noteText(note) === "") problems.push("Write the note text.");
    return noteStepEdits(recordId, old && noteStep(old), noteStep(note), old?.alsoAttachedTo === 0);
  });
}

/**
 * The edits of the citations of a part of a record that has its own (a place's name, a band's
 * member): the shared builder of the show editor and the record editors (`citationChanges`). The
 * new sources and people they name are made by `newCitedEdits`, once for the whole draft.
 */
export function citationEdits(recordId: number, base: { citations: CitationRow[] }, draft: { citations: CitationRow[] }, problems: string[]): Edit[] {
  const changes = citationChanges(recordId, base.citations, draft.citations, "this record");
  for (const change of changes) if (change.error) problems.push(`Citation: ${change.error}`);
  return changes.flatMap((change) => change.edits);
}

/**
 * The edits of a record's outside IDs: a new one is a create, a removed one a delete, a stored one
 * whose system or value changed an update (HSA-360). Every record editor and the show editor's
 * record panel call it. A blank value is a message in `problems`, and the row makes no edit.
 */
export function externalIdEdits(recordId: number, baseRows: ExternalIdRow[], rows: ExternalIdRow[], problems: string[]): Edit[] {
  return rowEdits(
    "ExternalId",
    rows,
    baseRows,
    (row) => {
      if (row.value.trim() === "") {
        problems.push("Enter the value of each outside ID.");
        return null;
      }
      return { entityId: recordId, linkSystemId: row.linkSystemId, value: row.value.trim() };
    },
    true,
  );
}
