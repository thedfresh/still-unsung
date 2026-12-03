"use client";

import type { NoteRow, PanelDraft } from "@/lib/records/edit-types";
import { AddRow, CARD, CheckField, patchRow, RemoveRow, Section, TextField, type Update } from "./controls";
import type { PanelProps } from "./panel-props";

/** The shared panel's words: the page text, the public flag and the notes. */
export function PageTextSection<D extends PanelDraft>({ draft, update }: PanelProps<D>) {
  const setField = (patch: Partial<D["fields"]>) => update((d) => ({ ...d, fields: { ...d.fields, ...patch } }));
  return (
    <Section id="page-text" title="Page text and visibility">
      <div className={CARD}>
        <TextField
          label="Page text"
          rows={8}
          value={draft.fields.pageText}
          onChange={(pageText) => setField({ pageText } as Partial<D["fields"]>)}
          hint="Markdown with wikilinks. It shows at the top of the public page. Leave it empty for none."
        />
        <CheckField label="The record is public" checked={draft.fields.publicMark} onChange={(publicMark) => setField({ publicMark } as Partial<D["fields"]>)} />
      </div>
    </Section>
  );
}

function NoteCard<D extends PanelDraft>({ row, index, update }: { row: NoteRow; index: number; update: Update<D> }) {
  const set = (patch: Partial<NoteRow>) => update((d) => ({ ...d, notes: patchRow(d.notes, row.key, patch) }));
  return (
    <li className={CARD}>
      {row.alsoAttachedTo > 0 ? (
        <p>
          This note is also attached to {row.alsoAttachedTo} other {row.alsoAttachedTo === 1 ? "record" : "records"}. An edit changes it there too.
        </p>
      ) : null}
      <TextField label={`Text of note ${index + 1}`} rows={4} value={row.body} onChange={(body) => set({ body })} />
      <CheckField label={`Note ${index + 1} is public`} checked={row.publicMark} onChange={(publicMark) => set({ publicMark })} />
      <RemoveRow list="notes" rowKey={row.key} label={`Remove note ${index + 1} from this record`} update={update} />
    </li>
  );
}

/** The record's notes. A new note and its link to the record save together. */
export function NotesSection<D extends PanelDraft>({ draft, update }: PanelProps<D>) {
  const shown = draft.notes.filter((n) => !n.removed);
  return (
    <Section id="notes" title="Notes">
      {shown.length === 0 ? <p>No notes on this record.</p> : null}
      <ul className="flex flex-col gap-3">
        {shown.map((row, index) => (
          <NoteCard key={row.key} row={row} index={index} update={update} />
        ))}
      </ul>
      <AddRow list="notes" label="Add a note" update={update} row={{ attachmentId: null, body: "", publicMark: false, alsoAttachedTo: 0 }} />
    </Section>
  );
}
