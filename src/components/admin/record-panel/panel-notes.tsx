"use client";

import { useState } from "react";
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

/** How many characters of a found note's opening words its Attach button shows. */
const ATTACH_LEAD = 40;

/**
 * A found note's Attach button names the note by its opening words, never by a bare ID (HSA-364):
 * 'Attach the note "Corry Arnold also lists…" to the show'. A note with no words is "this note".
 */
function attachWords(body: string, name: string): string {
  const lead = noteLead(body, ATTACH_LEAD);
  return lead ? `Attach the note "${lead}" to ${name}` : `Attach this note to ${name}`;
}

/**
 * "+ Attach a note from elsewhere" (HSA-358): find a stored note by its text, at most a few at a
 * time, and attach it to the record. The search runs on a click, so typing sends no request.
 */
function AttachNote({ panel, name, update, pending, findNotes }: RecordPanelProps & { panel: NonNullable<RecordPanelProps["panel"]>; findNotes: NonNullable<RecordPanelProps["findNotes"]> }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<FoundNote[] | string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!open) {
    return (
      <button type="button" disabled={pending} className={`${TEXT_BUTTON_CLASS} self-start`} aria-label={`Attach a note from elsewhere to ${name}`} onClick={() => setOpen(true)}>
        + Attach a note from elsewhere
      </button>
    );
  }
  const search = async () => {
    setBusy(true);
    setFound(await findNotes(q));
    setBusy(false);
  };
  const here = new Set(panel.notes.filter((n) => !n.removed).map((n) => n.noteId));
  return (
    <div role="group" aria-label={`Attach a note from elsewhere to ${name}`} className="flex flex-col gap-2 rounded-card border border-line p-3">
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
      >
        <label className={FIELD_CLASS}>
          Text in the note
          <input value={q} onChange={(e) => setQ(e.target.value)} className={INPUT_CLASS} />
        </label>
        <button type="submit" disabled={busy || q.trim().length < NOTE_SEARCH_MIN} className={BUTTON}>
          Find notes
        </button>
        <button type="button" className={BUTTON} onClick={() => setOpen(false)}>
          Close the note search
        </button>
      </form>
      {typeof found === "string" ? <p className="text-danger">{found}</p> : null}
      {Array.isArray(found) ? (
        found.length === 0 ? (
          <p>No note holds that text.</p>
        ) : (
          <ul aria-label="Notes found" className="flex flex-col gap-2">
            {found.map((note) => (
              <li key={note.noteId} className={`${ROW_CLASS} flex flex-col gap-1`}>
                <p className="line-clamp-3 whitespace-pre-wrap">{note.body}</p>
                <p className={HINT_CLASS}>
                  {note.publicMark ? "Public" : "Private"}. {note.attachedTo.length > 0 ? `Attached to ${note.attachedTo.join("; ")}.` : "Attached to no record."}
                </p>
                {here.has(note.noteId) ? (
                  <p className={HINT_CLASS}>Already on {name}.</p>
                ) : (
                  <button type="button" disabled={pending} className={`${BUTTON} self-start`} onClick={() => update((p, newKey) => attachNote(p, newKey("note"), note))}>
                    {attachWords(note.body, name)}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )
      ) : null}
    </div>
  );
}
