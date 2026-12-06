import { publicMarkField } from "@/lib/data/visibility/filters";
import type { Edit } from "@/lib/changes/draft-change";

/**
 * The one step that turns a note of a record into the edits of the shared save. The record
 * editors (`panelEdits`) and the show editor's record panel (`panelChanges`) both call it. Pure:
 * no database, no React.
 */

/** A note on a record, in the words both editors share. A new note has no IDs yet. */
export interface NoteStep {
  key: string;
  noteId: number | null;
  noteRev: number;
  attachmentId: number | null;
  body: string;
  /** Whether readers see the note. */
  publicMark: boolean;
  removed: boolean;
}

/** The text that is stored: stored bodies are not trimmed on write, so compare and write trimmed. */
export const noteText = (note: { body: string }) => note.body.trim();

/**
 * The edits of one note. `old` is the stored note (undefined for a new one). `orphan` says that
 * removing this attachment leaves the Note with no attachment, so the Note goes too; the caller
 * decides it over every record of its draft, never over one record alone.
 */
export function noteStepEdits(recordId: number, old: NoteStep | undefined, note: NoteStep, orphan: boolean): Edit[] {
  const body = noteText(note);
  if (note.noteId === null) {
    if (note.removed) return [];
    return [
      { op: "create", type: "Note", ref: note.key, fields: { body, ...publicMarkField(note.publicMark) } },
      { op: "create", type: "NoteAttachment", fields: { noteId: { ref: note.key }, entityId: recordId } },
    ];
  }
  if (!old) return [];
  if (note.removed) {
    const edits: Edit[] = [{ op: "delete", type: "NoteAttachment", id: old.attachmentId as number }];
    if (orphan) edits.push({ op: "delete", type: "Note", id: old.noteId as number, rev: old.noteRev });
    return edits;
  }
  const fields: Record<string, unknown> = {};
  if (body !== noteText(old)) fields.body = body;
  if (note.publicMark !== old.publicMark) Object.assign(fields, publicMarkField(note.publicMark));
  return Object.keys(fields).length > 0 ? [{ op: "update", type: "Note", id: old.noteId as number, rev: old.noteRev, fields }] : [];
}
