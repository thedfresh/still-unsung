import { citedOnProblem } from "@/lib/citations/cite";
import { publicMarkField } from "@/lib/data/visibility/filters";
import type { Edit } from "@/lib/changes/draft-change";
import type { CitationRow, ExternalIdRow, NoteRow, PanelDraft } from "./edit-types";
import { citationFields, orNull, rowEdits } from "./edit-values";
import { noteStepEdits, noteText, type NoteStep } from "./note-edits";

/**
 * The edits of the shared panel: notes, citations, outside IDs and references of one record
 * (`recordId` is its `entities` ID). The page text and the public mark are fields of the record
 * itself: `panelValues` gives them. Pure: no database, no React.
 */

/** The panel's two fields of the record's own row, as the shared save names them. */
export const panelValues = (fields: PanelDraft["fields"]) => ({ pageText: orNull(fields.pageText), ...publicMarkField(fields.publicMark) });

/** A note is attached by its own row. A note that no other record uses is deleted with its attachment. */
const noteStep = (note: NoteRow): NoteStep => ({ key: note.key, noteId: note.id, noteRev: note.rev, attachmentId: note.attachmentId, body: note.body, publicMark: note.publicMark, removed: note.removed });

/** The edits of a record's notes. A part of a record with its own notes (a place's name) calls it too. */
export function noteEdits(recordId: number, base: Pick<PanelDraft, "notes">, draft: Pick<PanelDraft, "notes">, problems: string[]): Edit[] {
  const baseOf = new Map(base.notes.map((note) => [note.key, note]));
  return draft.notes.flatMap((note) => {
    const old = baseOf.get(note.key);
    if (!note.removed && noteText(note) === "") problems.push("Write the note text.");
    return noteStepEdits(recordId, old && noteStep(old), noteStep(note), old?.alsoAttachedTo === 0);
  });
}

const TARGET_FIELD = { source: "sourceId", recording: "recordingId", contributor: "contributorId" } as const;

/** The edits of a record's citations. A part of a record with its own citations (a place's name) calls it too. */
export function citationEdits(recordId: number, base: Pick<PanelDraft, "citations">, draft: Pick<PanelDraft, "citations">, problems: string[]): Edit[] {
  const values = (row: CitationRow) => {
    const target = Number(row.target.trim());
    if (!Number.isInteger(target) || target <= 0) {
      problems.push(`Citation: enter the ${row.kind} ID as a whole number.`);
      return null;
    }
    const date = citedOnProblem(row.citedOn);
    if (date) {
      problems.push(`Citation, cited on: ${date}`);
      return null;
    }
    return citationFields(recordId, { aspect: orNull(row.aspect), [TARGET_FIELD[row.kind]]: target, place: row.place, citedOn: row.citedOn, excerpt: row.excerpt, note: row.note });
  };
  return rowEdits("Citation", draft.citations, base.citations, values, false);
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

function linkEdits(recordId: number, base: PanelDraft, draft: PanelDraft, problems: string[]): Edit[] {
  const externalIds = externalIdEdits(recordId, base.externalIds, draft.externalIds, problems);
  const references = rowEdits(
    "Reference",
    draft.references,
    base.references,
    (row) => {
      const to = Number(row.target.trim());
      if (!Number.isInteger(to) || to <= 0) {
        problems.push("Reference: enter the record ID as a whole number.");
        return null;
      }
      return { fromId: recordId, toId: to, referenceKindId: row.referenceKindId, certainty: row.certainty, note: orNull(row.note) };
    },
    false,
  );
  return [...externalIds, ...references];
}

/** The edits of the rows the panel owns. Messages for the form go to `problems`. */
export function panelEdits(recordId: number, base: PanelDraft, draft: PanelDraft, problems: string[]): Edit[] {
  return [...noteEdits(recordId, base, draft, problems), ...citationEdits(recordId, base, draft, problems), ...linkEdits(recordId, base, draft, problems)];
}
