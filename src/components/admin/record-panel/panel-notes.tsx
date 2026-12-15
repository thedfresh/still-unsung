"use client";

import { useEffect, useId, useState } from "react";
import { Combobox, useSuggestions, type ComboOption } from "@/components/ui/combobox";
import { panelRowProps } from "./panel-row";
import { ListButton } from "@/components/admin/record-editor/controls";
import { ListRow, RowList } from "@/components/admin/ui/list-row";
import { PickerLine } from "@/components/admin/ui/picker-line";
import { useSettledWords } from "@/components/admin/ui/settled-words";
import { BUTTON_CLASS, HINT_CLASS, INPUT_CLASS, TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import { TextEditor } from "@/components/admin/ui/text-editor";
import { VisibilitySwitch } from "@/components/admin/ui/visibility-switch";
import { noteLead } from "@/lib/data/text/lead";
import { addNote, attachNote, isAttaching, NOTE_SEARCH_MIN, panelNoteNames, patchNote, removeNote, type FoundNote, type PanelNote } from "@/lib/records/record-panel";
import type { RecordPanelProps } from "./record-panel";

const BUTTON = BUTTON_CLASS.secondary;

/**
 * One note, in the one row pattern (HSA-511): its text in the one editor, who sees it, where else
 * it is attached, and Delete in the ⋯ menu. Notes have no order. A removed note has no menu, only
 * Keep.
 */
function NoteCard({ note, noteName, index, count, props }: { note: PanelNote; noteName: string; index: number; count: number; props: RecordPanelProps }) {
  const { name, update, marks, pending } = props;
  const mark = marks.get(note.key);
  const title = `${noteName} on ${name}`;
  const set = (patch: Parameters<typeof patchNote>[2]) => update((p) => patchNote(p, note.key, patch));
  return (
    <ListRow name={title} index={index} count={count} {...panelRowProps(note, mark, pending, () => update((p) => removeNote(p, note.key)))}>
      <div className="flex min-w-0 flex-1 basis-full flex-col gap-2">
        {note.elsewhere.length > 0 ? <p>This note is also attached to {note.elsewhere.join("; ")}. An edit changes it there too.</p> : null}
        {isAttaching(note) && !note.removed ? (
          // A stored note attached in the draft: its text is edited where it is stored, once the attachment saves.
          <>
            <p className="whitespace-pre-wrap">{note.body}</p>
            <p className={HINT_CLASS}>Attached from elsewhere when you save. {note.publicMark ? "Public." : "Private."}</p>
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
            <TextEditor label={`Text of ${title}`} rows={4} hint="Markdown with wikilinks." value={note.body} onChange={(body) => set({ body })} />
            <VisibilitySwitch title={title} value={note.publicMark} onChange={(publicMark) => set({ publicMark })} />
          </>
        )}
      </div>
    </ListRow>
  );
}

/** The record's notes, public and private. A new note and its link to the record save together. */
export function PanelNotes(props: RecordPanelProps & { panel: NonNullable<RecordPanelProps["panel"]> }) {
  const { panel, name, update, pending } = props;
  // Each note by its text as it was when the note showed, so its label holds still while it is typed (HSA-541).
  const settled = useSettledWords(panel.notes, (note) => note.body);
  const names = panelNoteNames(panel.notes.map((note) => ({ ...note, body: settled(note) })));
  return (
    <div className="flex flex-col gap-2">
      <h4 className="font-semibold">Notes</h4>
      {panel.notes.length === 0 ? <p>No notes on {name}.</p> : null}
      <RowList label={`Notes on ${name}`}>
        {panel.notes.map((note, index) => (
          <NoteCard key={note.key} note={note} noteName={names.get(note.key) ?? "the note"} index={index} count={panel.notes.length} props={props} />
        ))}
      </RowList>
      <ListButton label={`Add a note to ${name}`} disabled={pending} onClick={() => update((p, newKey) => addNote(p, newKey("note"), "", false))} />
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
 * "+ Attach a note from elsewhere" (HSA-358, HSA-421): the button opens the search on the one
 * picker line (HSA-513), with the cursor in it. Type some words of a stored note and the matches
 * narrow as you type, in the shared drop-down. Each match shows the note's opening words and, as
 * its detail, who sees it and where it is attached. A pick attaches the note to the record and
 * closes the line; so do Escape and "Close the note search". The text needs `NOTE_SEARCH_MIN`
 * characters; the server takes at most 100.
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
  useEffect(() => {
    if (open) document.getElementById(id)?.focus();
  }, [open, id]);
  if (!open) {
    return <ListButton label={`Attach a note from elsewhere to ${name}`} disabled={pending} onClick={() => setOpen(true)} />;
  }
  const here = new Set(panel.notes.filter((n) => !n.removed).map((n) => n.noteId));
  // A note that is on the record already is not an option: attaching it again would do nothing.
  const options: ComboOption[] | null = long && items ? items.filter((note) => !here.has(note.noteId)).map((note) => ({ key: String(note.noteId), label: noteLead(note.body, NOTE_LEAD) || "(a note with no words)", detail: noteDetail(note) })) : null;
  return (
    <div role="group" aria-label={`Attach a note from elsewhere to ${name}`} className="flex flex-col gap-2" onKeyDown={(event) => (event.key === "Escape" ? setOpen(false) : undefined)}>
      <PickerLine
        label="Note to attach"
        word="note"
        chosen={null}
        emptyText="None"
        open
        onOpenChange={setOpen}
        search={
          <>
            <label htmlFor={id} className="sr-only">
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
                setOpen(false);
              }}
            />
          </>
        }
      />
      <button type="button" className={`${TEXT_BUTTON_CLASS} self-start`} onClick={() => setOpen(false)}>
        Close the note search
      </button>
    </div>
  );
}
