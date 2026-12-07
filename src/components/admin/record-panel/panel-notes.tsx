"use client";

import { useId, useState } from "react";
import { Combobox, useSuggestions, type ComboOption } from "@/components/ui/combobox";
import { markClass, MarkWord } from "@/components/admin/drafts/marks";
import { IconAction } from "@/components/admin/ui/icon-action";
import { BUTTON_CLASS, FIELD_CLASS, HINT_CLASS, INPUT_CLASS, ROW_CLASS, TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import { MarkdownBody } from "@/components/ui/markdown-body";
import { noteLead } from "@/lib/data/text/lead";
import { addNote, attachNote, isAttaching, NOTE_SEARCH_MIN, patchNote, removeNote, type FoundNote, type PanelNote } from "@/lib/records/record-panel";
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
      {isAttaching(note) && !note.removed ? (
        // A stored note attached in the draft: its text is edited where it is stored, once the attachment saves.
        <>
          <p className="whitespace-pre-wrap">{note.body}</p>
          <p className={HINT_CLASS}>Attached from elsewhere when you save. {note.publicMark ? "Public." : "Private."}</p>
          <IconAction icon="remove" words={`Remove ${title}`} disabled={pending} className="self-start" onClick={() => update((p) => removeNote(p, note.key))} />
        </>
      ) : note.removed ? (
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
            <IconAction icon="remove" words={`Remove ${title}`} disabled={pending} onClick={() => update((p) => removeNote(p, note.key))} />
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
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={pending} className={BUTTON} onClick={() => update((p, newKey) => addNote(p, newKey("note"), "", false))}>
          Add a note to {name}
        </button>
      </div>
      {props.findNotes ? <AttachNote {...props} findNotes={props.findNotes} panel={panel} /> : null}
    </div>
  );
}

/** How many characters of a found note's opening words its row in the list shows. */
const NOTE_LEAD = 80;

/** The small second line of a found note: who sees it, and where it is attached now. */
function noteDetail(note: FoundNote): string {
  const where = note.attachedTo.length > 0 ? `attached to ${note.attachedTo.join("; ")}` : "attached to no record";
  return `${note.publicMark ? "Public" : "Private"}, ${where}`;
}

/**
 * "+ Attach a note from elsewhere" (HSA-358, HSA-421): type some words of a stored note and the
 * matches narrow as you type, in the shared drop-down. Each match shows the note's opening words
 * and, as its detail, who sees it and where it is attached. A pick attaches the note to the record.
 * The text needs `NOTE_SEARCH_MIN` characters; the server takes at most 100.
 */
function AttachNote({ panel, name, update, pending, findNotes }: RecordPanelProps & { panel: NonNullable<RecordPanelProps["panel"]>; findNotes: NonNullable<RecordPanelProps["findNotes"]> }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [waiting, setWaiting] = useState(false);
  const long = q.trim().length >= NOTE_SEARCH_MIN;
  const { items, problem } = useSuggestions(long ? q : "", async (text) => {
    const found = await findNotes(text);
    if (typeof found === "string") throw new Error(found);
    return found;
  });
  if (!open) {
    return (
      <button type="button" disabled={pending} className={`${TEXT_BUTTON_CLASS} self-start`} aria-label={`Attach a note from elsewhere to ${name}`} onClick={() => setOpen(true)}>
        + Attach a note from elsewhere
      </button>
    );
  }
  const here = new Set(panel.notes.filter((n) => !n.removed).map((n) => n.noteId));
  // A note that is on the record already is not an option: attaching it again would do nothing.
  const options: ComboOption[] | null = long && items ? items.filter((note) => !here.has(note.noteId)).map((note) => ({ key: String(note.noteId), label: noteLead(note.body, NOTE_LEAD) || "(a note with no words)", detail: noteDetail(note) })) : null;
  return (
    <div role="group" aria-label={`Attach a note from elsewhere to ${name}`} className="flex flex-col gap-2 rounded-card border border-line p-3">
      <label htmlFor={id} className={FIELD_CLASS}>
        Text in the note
      </label>
      <Combobox
        id={id}
        type="text"
        value={q}
        onValueChange={(text) => {
          setQ(text);
          setWaiting(false);
        }}
        options={options}
        listLabel="Notes found"
        emptyText={items && items.length > 0 ? `Every note with that text is on ${name} already.` : "No note holds that text."}
        problem={problem ?? (waiting ? "The save is running. Pick the note again when it ends." : null)}
        placeholder={`At least ${NOTE_SEARCH_MIN} letters`}
        inputClassName={INPUT_CLASS}
        onSelect={(option) => {
          const note = items?.find((n) => String(n.noteId) === option.key);
          if (!note || here.has(note.noteId)) return;
          if (pending) {
            // Say why nothing happened: the editor takes no change while it saves.
            setWaiting(true);
            return;
          }
          update((p, newKey) => attachNote(p, newKey("note"), note));
          setQ("");
        }}
      />
      <button type="button" className={`${BUTTON} self-start`} onClick={() => setOpen(false)}>
        Close the note search
      </button>
    </div>
  );
}
