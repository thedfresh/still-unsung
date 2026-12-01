"use client";

import { useState } from "react";
import type { DraftNote } from "@/lib/shows/draft";
import { addNote, patchNote, removeNote } from "@/lib/shows/draft-ops";
import { BUTTON, FIELD, INPUT, markClass, MarkWord, PRIMARY, SECTION_CARD, useEditor } from "./editor-context";

function Visibility({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className={FIELD}>
      {label}
      <select value={value ? "public" : "private"} onChange={(e) => onChange(e.target.value === "public")} className={INPUT}>
        <option value="private">Private: only admins see it</option>
        <option value="public">Public: readers see it</option>
      </select>
    </label>
  );
}

function NoteRow({ note, index }: { note: DraftNote; index: number }) {
  const { update, marks, pending } = useEditor();
  const mark = marks.get(note.key);
  const name = `note ${index + 1}`;
  return (
    <li className={`${SECTION_CARD} ${markClass(mark)} flex flex-col gap-2`}>
      <MarkWord kind={mark} />
      {note.alsoAttachedTo > 0 ? (
        <p>
          This note is also attached to {note.alsoAttachedTo} other {note.alsoAttachedTo === 1 ? "record" : "records"}. An edit changes it there too.
        </p>
      ) : null}
      {note.removed ? (
        <>
          <p className="whitespace-pre-wrap">{note.body}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={pending} className={BUTTON} onClick={() => update((d) => removeNote(d, note.key, false))}>
              Keep {name} on this show
            </button>
          </div>
        </>
      ) : (
        <>
          <label className={FIELD}>
            Text of {name}
            <textarea value={note.body} onChange={(e) => update((d) => patchNote(d, note.key, { body: e.target.value }))} rows={4} className={INPUT} />
          </label>
          <Visibility label={`Who sees ${name}`} value={note.isPublic} onChange={(isPublic) => update((d) => patchNote(d, note.key, { isPublic }))} />
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={pending} className={BUTTON} onClick={() => update((d) => removeNote(d, note.key))}>
              Remove {name} from this show
            </button>
          </div>
        </>
      )}
    </li>
  );
}

/** The show's notes, public and private. A new note and its link to the show save together. */
export function NotesSection() {
  const { doc, update, pending, fail } = useEditor();
  const [body, setBody] = useState("");
  const [isPublic, setIsPublic] = useState(false);
  return (
    <section aria-labelledby="notes" className="flex flex-col gap-3">
      <h2 id="notes" className="text-xl font-semibold">
        Notes
      </h2>
      {doc.notes.length === 0 ? (
        <p>No notes on this show.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {doc.notes.map((note, index) => (
            <NoteRow key={note.key} note={note} index={index} />
          ))}
        </ul>
      )}
      <form
        aria-labelledby="add-note"
        className={`${SECTION_CARD} flex flex-col gap-3`}
        onSubmit={(event) => {
          event.preventDefault();
          if (body.trim() === "") return fail("Write the note text.");
          update((d) => addNote(d, body.trim(), isPublic));
          setBody("");
        }}
      >
        <h3 id="add-note" className="font-semibold">
          Add a note
        </h3>
        <label className={FIELD}>
          Text of the new note
          <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={4} className={INPUT} />
        </label>
        <Visibility label="Who sees the new note" value={isPublic} onChange={setIsPublic} />
        <button type="submit" disabled={pending} className={`${PRIMARY} self-start`}>
          Add the note
        </button>
      </form>
    </section>
  );
}
