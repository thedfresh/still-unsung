"use client";

import { TextEditor } from "@/components/admin/ui/text-editor";
import { VisibilitySwitch } from "@/components/admin/ui/visibility-switch";
import type { NoteRow, PanelDraft } from "@/lib/records/edit-types";
import { PanelMentions } from "@/components/admin/record-panel/panel-mentions";
import { PanelNotes } from "@/components/admin/record-panel/panel-notes";
import { ListRow } from "@/components/admin/ui/list-row";
import { CheckField, dropRow, patchRow, Section, useFieldBox, type Update } from "./controls";
import { panelProps } from "./panel-adapter";
import type { PanelProps } from "./panel-props";

export const PAGE_TEXT_HINT = "Markdown with wikilinks. It shows at the top of the public page. Leave it empty for none.";

/** The shared panel's words: the page text, the public flag and the notes. */
export function PageTextSection<D extends PanelDraft>({ draft, update }: PanelProps<D>) {
  const fieldBox = useFieldBox();
  const setField = (patch: Partial<D["fields"]>) => update((d) => ({ ...d, fields: { ...d.fields, ...patch } }));
  return (
    <Section id="page-text" title="Page text and visibility" kind="notes" note={draft.fields.publicMark ? "Public" : "Not public"}>
      <div className={fieldBox}>
        <TextEditor label="Page text" rows={8} hint={PAGE_TEXT_HINT} value={draft.fields.pageText} onChange={(pageText) => setField({ pageText } as Partial<D["fields"]>)} />
        <CheckField label="The record is public" checked={draft.fields.publicMark} onChange={(publicMark) => setField({ publicMark } as Partial<D["fields"]>)} />
      </div>
    </Section>
  );
}

/** Who sees the record, as the page text card's strip says it: "Public ▾". The show's card uses it too (HSA-555). */
export function PublicChoice({ noun, value, onChange, disabled = false }: { noun: string; value: boolean; onChange: (publicMark: boolean) => void; disabled?: boolean }) {
  return (
    <label className="inline-flex items-center gap-1">
      <span className="sr-only">Who sees this {noun}</span>
      <select value={value ? "public" : "private"} disabled={disabled} onChange={(event) => onChange(event.target.value === "public")} className="min-h-9 cursor-pointer rounded-control border-0 bg-transparent py-0 pl-1 pr-6 font-medium text-inherit">
        <option value="public">Public</option>
        <option value="private">Not public</option>
      </select>
    </label>
  );
}

/**
 * The page text as the largest card of a panel (HSA-536): the sand strip with who sees the record
 * ("Public ▾"), then the short toolbar over the one text editor, with `[[` links.
 */
export function PageTextCard<D extends PanelDraft>({ draft, update, noun }: PanelProps<D> & { noun: string }) {
  const setField = (patch: Partial<D["fields"]>) => update((d) => ({ ...d, fields: { ...d.fields, ...patch } }));
  return (
    <Section id="page-text" title="Page text" kind="notes" note={<PublicChoice noun={noun} value={draft.fields.publicMark} onChange={(publicMark) => setField({ publicMark } as Partial<D["fields"]>)} />}>
      <TextEditor toolbar label="Page text" rows={12} hint={`${PAGE_TEXT_HINT} Type [[ to link a show, song or person.`} value={draft.fields.pageText} onChange={(pageText) => setField({ pageText } as Partial<D["fields"]>)} />
    </Section>
  );
}

/** The record's notes and mentions, as one of the small cards under the page text (HSA-536). */
export function NotesCard<D extends PanelDraft>(props: PanelProps<D>) {
  const panel = panelProps(props);
  return (
    <Section id="notes" title="Notes" kind="notes" half>
      <PanelNotes {...panel} />
      <PanelMentions {...panel} />
    </Section>
  );
}

/**
 * One note of a record, or of a part of a record that has its own notes (a place's name), as a row
 * of a `RowList` (HSA-511). Notes have no order, so the ⋯ menu has only Delete: it takes the note
 * off this record.
 */
export function NoteCard<D extends { notes: NoteRow[] }>({ row, name, index, count, update }: { row: NoteRow; name: string; index: number; count: number; update: Update<D> }) {
  const set = (patch: Partial<NoteRow>) => update((d) => ({ ...d, notes: patchRow(d.notes, row.key, patch) }));
  return (
    <ListRow rowKey={row.key} name={name} index={index} count={count} added={row.id === null} onDelete={() => update((d) => ({ ...d, notes: dropRow(d.notes, row.key) }))}>
      <div className="flex min-w-0 flex-1 basis-full flex-col gap-3">
        {row.alsoAttachedTo > 0 ? (
          <p>
            This note is also attached to {row.alsoAttachedTo} other {row.alsoAttachedTo === 1 ? "record" : "records"}. An edit changes it there too.
          </p>
        ) : null}
        <TextEditor label={`Text of ${name}`} rows={4} hint="Markdown with wikilinks." value={row.body} onChange={(body) => set({ body })} />
        <VisibilitySwitch title={name} value={row.publicMark} onChange={(publicMark) => set({ publicMark })} />
      </div>
    </ListRow>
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
    <Section id="notes" title="Notes and mentions" kind="notes">
      <PanelNotes {...panel} />
      <PanelMentions {...panel} />
    </Section>
  );
}
