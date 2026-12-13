"use client";

import { useState } from "react";
import { HINT_CLASS } from "@/components/admin/ui/styles";
import { MarkdownBody } from "@/components/ui/markdown-body";
import type { NoteRow, PanelDraft } from "@/lib/records/edit-types";
import { PanelMentions } from "@/components/admin/record-panel/panel-mentions";
import { PanelNotes } from "@/components/admin/record-panel/panel-notes";
import { BUTTON, CARD, CheckField, patchRow, RemoveRow, Section, TextField, useFieldBox, type Update } from "./controls";
import { panelProps } from "./panel-adapter";
import type { PanelProps } from "./panel-props";

const PAGE_TEXT_HINT = "Markdown with wikilinks. It shows at the top of the public page. Leave it empty for none.";

/**
 * A record's page text (item 144): the Markdown box, or its preview. Every editor that edits a
 * page text uses this one control: the shared panel and the show editor's record footer.
 */
export function PageTextField({ label, value, onChange, rows = 8 }: { label: string; value: string; onChange: (value: string) => void; rows?: number }) {
  const [preview, setPreview] = useState(false);
  const lower = label.charAt(0).toLowerCase() + label.slice(1);
  return (
    <div className="flex flex-col gap-2">
      {preview ? (
        <div role="region" aria-label={`Preview of ${lower}`} className="flex flex-col gap-2 rounded-card border border-line p-3">
          {value.trim() === "" ? <p className={HINT_CLASS}>The page text is empty.</p> : <MarkdownBody source={value} />}
        </div>
      ) : (
        <TextField label={label} rows={rows} value={value} onChange={onChange} hint={PAGE_TEXT_HINT} />
      )}
      <button type="button" className={`${BUTTON} self-start`} aria-pressed={preview} onClick={() => setPreview(!preview)}>
        {preview ? `Write ${lower}` : `Preview ${lower}`}
      </button>
    </div>
  );
}

/** The shared panel's words: the page text, the public flag and the notes. */
export function PageTextSection<D extends PanelDraft>({ draft, update }: PanelProps<D>) {
  const fieldBox = useFieldBox();
  const setField = (patch: Partial<D["fields"]>) => update((d) => ({ ...d, fields: { ...d.fields, ...patch } }));
  return (
    <Section id="page-text" title="Page text and visibility">
      <div className={fieldBox}>
        <PageTextField label="Page text" value={draft.fields.pageText} onChange={(pageText) => setField({ pageText } as Partial<D["fields"]>)} />
        <CheckField label="The record is public" checked={draft.fields.publicMark} onChange={(publicMark) => setField({ publicMark } as Partial<D["fields"]>)} />
      </div>
    </Section>
  );
}

/** One note of a record, or of a part of a record that has its own notes (a place's name). */
export function NoteCard<D extends { notes: NoteRow[] }>({ row, index, update }: { row: NoteRow; index: number; update: Update<D> }) {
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

/**
 * The record's notes and mentions, with the show editor's record panel parts (HSA-454): a note has
 * a Markdown preview and "Attach a note from elsewhere"; a mention has a picker for the record it
 * names, "said by" and a date. A new note and its link to the record save together.
 */
export function NotesSection<D extends PanelDraft>(props: PanelProps<D>) {
  const panel = panelProps(props);
  return (
    <Section id="notes" title="Notes and mentions">
      <PanelNotes {...panel} />
      <PanelMentions {...panel} />
    </Section>
  );
}
