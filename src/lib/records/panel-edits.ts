import { publicMarkField } from "@/lib/data/visibility/filters";
import type { Edit } from "@/lib/shows/edit-edits";
import type { CitationRow, PanelDraft } from "./edit-types";
import { orNull, rowEdits } from "./edit-values";

/**
 * The edits of the shared panel: notes, citations, outside IDs and references of one record
 * (`recordId` is its `entities` ID). The page text and the public mark are fields of the record
 * itself: `panelValues` gives them. Pure: no database, no React.
 */

/** The panel's two fields of the record's own row, as the shared save names them. */
export const panelValues = (fields: PanelDraft["fields"]) => ({ pageText: orNull(fields.pageText), ...publicMarkField(fields.publicMark) });

/** A note is attached by its own row. A note that no other record uses is deleted with its attachment. */
function noteEdits(recordId: number, base: PanelDraft, draft: PanelDraft, problems: string[]): Edit[] {
  const baseOf = new Map(base.notes.map((note) => [note.key, note]));
  const edits: Edit[] = [];
  for (const note of draft.notes) {
    const old = baseOf.get(note.key);
    const body = note.body.trim();
    if (!old) {
      if (note.removed) continue;
      if (body === "") problems.push("Write the note text.");
      edits.push({ op: "create", type: "Note", ref: note.key, fields: { body, ...publicMarkField(note.publicMark) } });
      edits.push({ op: "create", type: "NoteAttachment", fields: { noteId: { ref: note.key }, entityId: recordId } });
    } else if (note.removed) {
      edits.push({ op: "delete", type: "NoteAttachment", id: old.attachmentId as number });
      if (old.alsoAttachedTo === 0) edits.push({ op: "delete", type: "Note", id: old.id as number, rev: old.rev });
    } else {
      if (body === "") problems.push("Write the note text.");
      const fields: Record<string, unknown> = {};
      if (body !== old.body) fields.body = body;
      if (note.publicMark !== old.publicMark) Object.assign(fields, publicMarkField(note.publicMark));
      if (Object.keys(fields).length > 0) edits.push({ op: "update", type: "Note", id: old.id as number, rev: old.rev, fields });
    }
  }
  return edits;
}

const TARGET_FIELD = { source: "sourceId", recording: "recordingId", contributor: "contributorId" } as const;

function citationEdits(recordId: number, base: PanelDraft, draft: PanelDraft, problems: string[]): Edit[] {
  const values = (row: CitationRow) => {
    const target = Number(row.target.trim());
    if (!Number.isInteger(target) || target <= 0) {
      problems.push(`Citation: enter the ${row.kind} ID as a whole number.`);
      return null;
    }
    return { entityId: recordId, aspect: orNull(row.aspect), [TARGET_FIELD[row.kind]]: target, place: orNull(row.place), note: orNull(row.note) };
  };
  return rowEdits("Citation", draft.citations, base.citations, values, false);
}

function linkEdits(recordId: number, base: PanelDraft, draft: PanelDraft, problems: string[]): Edit[] {
  const externalIds = rowEdits(
    "ExternalId",
    draft.externalIds,
    base.externalIds,
    (row) => {
      if (row.value.trim() === "") {
        problems.push("Enter the value of each outside ID.");
        return null;
      }
      return { entityId: recordId, linkSystemId: row.linkSystemId, value: row.value.trim() };
    },
    false,
  );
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
