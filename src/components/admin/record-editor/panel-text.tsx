"use client";

import { TextEditor } from "@/components/admin/ui/text-editor";
import { VisibilitySwitch } from "@/components/admin/ui/visibility-switch";
import type { NoteRow, PanelDraft } from "@/lib/records/edit-types";
import { PanelMentions } from "@/components/admin/record-panel/panel-mentions";
import { PanelNotes } from "@/components/admin/record-panel/panel-notes";
import { ListRow } from "@/components/admin/ui/list-row";
import { CheckField, dropRow, fieldPaths, patchRow, Section, useFieldBox, type Update } from "./controls";
import { panelProps } from "./panel-adapter";
import type { PanelProps } from "./panel-props";
import { countPart, pageTextSummary, summaryWords } from "@/lib/data/wording/record-groups";

export const PAGE_TEXT_HINT = "Markdown with wikilinks. It shows at the top of the public page. Leave it empty for none.";

/** The shared panel's words: the page text, the public flag and the notes. */
export function PageTextSection<D extends PanelDraft>({ draft, update }: PanelProps<D>) {
  const fieldBox = useFieldBox();
  const setField = (patch: Partial<D["fields"]>) => update((d) => ({ ...d, fields: { ...d.fields, ...patch } }));
  return (
    <Section id="page-text" title="Page text and visibility" summary={pageTextSummary(draft.fields.pageText, draft.fields.publicMark)} changes={fieldPaths("pageText", "publicMark")}>
      <div className={fieldBox}>
        <TextEditor label="Page text" rows={8} hint={PAGE_TEXT_HINT} value={draft.fields.pageText} onChange={(pageText) => setField({ pageText } as Partial<D["fields"]>)} />
        <CheckField label="The record is public" checked={draft.fields.publicMark} onChange={(publicMark) => setField({ publicMark } as Partial<D["fields"]>)} />
      </div>
    </Section>
  );
}

/**
 * One note of a record, or of a part of a record that has its own notes (a place's name), as a row
 * of a `RowList` (HSA-511). Notes have no order, so the ⋯ menu has only Delete: it takes the note
 * off this record.
 */
export function NoteCard<D extends { notes: NoteRow[] }>({ row, index, count, update }: { row: NoteRow; index: number; count: number; update: Update<D> }) {
  const set = (patch: Partial<NoteRow>) => update((d) => ({ ...d, notes: patchRow(d.notes, row.key, patch) }));
  return (
    <ListRow rowKey={row.key} name={`note ${index + 1}`} index={index} count={count} onDelete={() => update((d) => ({ ...d, notes: dropRow(d.notes, row.key) }))}>
      <div className="flex min-w-0 flex-1 basis-full flex-col gap-3">
        {row.alsoAttachedTo > 0 ? (
          <p>
            This note is also attached to {row.alsoAttachedTo} other {row.alsoAttachedTo === 1 ? "record" : "records"}. An edit changes it there too.
          </p>
        ) : null}
        <TextEditor label={`Text of note ${index + 1}`} rows={4} hint="Markdown with wikilinks." value={row.body} onChange={(body) => set({ body })} />
        <VisibilitySwitch title={`note ${index + 1}`} value={row.publicMark} onChange={(publicMark) => set({ publicMark })} />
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
  const { notes, references } = props.draft;
  const summary = summaryWords([countPart("Notes", notes.filter((n) => !n.removed).length), countPart("Mentions", references.filter((m) => !m.removed).length)]);
  return (
    <Section id="notes" title="Notes and mentions" summary={summary} changes={["notes", "references"]}>
      <PanelNotes {...panel} />
      <PanelMentions {...panel} />
    </Section>
  );
}
