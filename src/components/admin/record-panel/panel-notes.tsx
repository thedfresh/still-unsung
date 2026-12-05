"use client";

import { useState } from "react";
import { markClass, MarkWord } from "@/components/admin/drafts/marks";
import { BUTTON_CLASS, FIELD_CLASS, HINT_CLASS, INPUT_CLASS, ROW_CLASS } from "@/components/admin/ui/styles";
import { MarkdownBody } from "@/components/ui/markdown-body";
import { addNote, patchNote, removeNote, type PanelNote } from "@/lib/records/record-panel";
import type { RecordPanelProps } from "./record-panel";

const BUTTON = BUTTON_CLASS.secondary;

function Visibility({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className={FIELD_CLASS}>
      {label}
      <select value={value ? "public" : "private"} onChange={(e) => onChange(e.target.value === "public")} className={INPUT_CLASS}>
        <option value="private">Private: only admins see it</option>
        <option value="public">Public: readers see it</option>
      </select>
    </label>
  );
}

/** One note: its text with a preview, who sees it, where else it is attached, and Remove. */
function NoteCard({ note, index, props }: { note: PanelNote; index: number; props: RecordPanelProps }) {
  const { name, update, marks, pending } = props;
  const [preview, setPreview] = useState(false);
  const mark = marks.get(note.key);
  const title = `note ${index + 1} on ${name}`;
  const set = (patch: Parameters<typeof patchNote>[2]) => update((p) => patchNote(p, note.key, patch));
  return (
    <li className={`${ROW_CLASS} ${markClass(mark)} flex flex-col gap-2`}>
      <MarkWord kind={mark} />
      {note.elsewhere.length > 0 ? <p>This note is also attached to {note.elsewhere.join("; ")}. An edit changes it there too.</p> : null}
      {note.removed ? (
        <>
          <p className="whitespace-pre-wrap">{note.body}</p>
          <button type="button" disabled={pending} className={`${BUTTON} self-start`} onClick={() => update((p) => removeNote(p, note.key, false))}>
            Keep {title}
          </button>
        </>
      ) : (
        <>
          {preview ? (
            <div aria-label={`Preview of ${title}`} role="region" className="flex flex-col gap-2 rounded-card border border-line p-3">
              {note.body.trim() === "" ? <p className={HINT_CLASS}>The note is empty.</p> : <MarkdownBody source={note.body} />}
            </div>
          ) : (
            <label className={FIELD_CLASS}>
              Text of {title}
              <textarea value={note.body} onChange={(e) => set({ body: e.target.value })} rows={4} className={INPUT_CLASS} />
              <span className="font-normal text-muted">Markdown with wikilinks.</span>
            </label>
          )}
          <Visibility label={`Who sees ${title}`} value={note.publicMark} onChange={(publicMark) => set({ publicMark })} />
          <div className="flex flex-wrap gap-2">
            <button type="button" className={BUTTON} aria-pressed={preview} onClick={() => setPreview(!preview)}>
              {preview ? `Write ${title}` : `Preview ${title}`}
            </button>
            <button type="button" disabled={pending} className={BUTTON} onClick={() => update((p) => removeNote(p, note.key))}>
              Remove {title}
            </button>
          </div>
        </>
      )}
    </li>
  );
}

/** The record's notes, public and private. A new note and its link to the record save together. */
export function PanelNotes(props: RecordPanelProps & { panel: NonNullable<RecordPanelProps["panel"]> }) {
  const { panel, name, update, pending } = props;
  return (
    <div className="flex flex-col gap-2">
      <h4 className="font-semibold">Notes</h4>
      {panel.notes.length === 0 ? <p>No notes on {name}.</p> : null}
      <ul className="flex flex-col gap-2">
        {panel.notes.map((note, index) => (
          <NoteCard key={note.key} note={note} index={index} props={props} />
        ))}
      </ul>
      <button type="button" disabled={pending} className={`${BUTTON} self-start`} onClick={() => update((p, newKey) => addNote(p, newKey("note"), "", false))}>
        Add a note to {name}
      </button>
    </div>
  );
}
