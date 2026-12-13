import { findNotesForRecordAction } from "@/app/admin/picker-action";
import type { RecordPanelProps } from "@/components/admin/record-panel/record-panel";
import type { PanelDraft } from "@/lib/records/edit-types";
import type { DraftPanel, FoundNote } from "@/lib/records/record-panel";
import { newKey } from "./controls";
import type { PanelProps } from "./panel-props";

/**
 * The record panel's parts (notes, mentions) of the show editor, on the draft of a record editor
 * (HSA-454): the controls are the same, so a note has a preview and "Attach a note from
 * elsewhere", and a mention has a picker, "said by" and a date, on every record.
 */

/** The draft's panel rows as the panel reads them. */
export const panelOf = (draft: PanelDraft): DraftPanel => ({ entityId: 0, notes: draft.notes, mentions: draft.references, citations: draft.citations, externalIds: draft.externalIds });

/** The notes found for "Attach a note from elsewhere"; a string is a refusal in words. */
async function findNotes(q: string): Promise<FoundNote[] | string> {
  const found = await findNotesForRecordAction({ q });
  return found.ok ? found.data : found.error.message;
}

/** What the record panel's parts need, from the editor's draft and its way to change it. */
export function panelProps<D extends PanelDraft>({ draft, update, data }: PanelProps<D>): RecordPanelProps & { panel: DraftPanel } {
  return {
    name: "this record",
    panel: panelOf(draft),
    facts: undefined,
    referenceKinds: data.referenceKinds,
    marks: new Map(),
    pending: false,
    findNotes,
    update: (change) =>
      update((d) => {
        const next = change(panelOf(d), (kind) => newKey(kind));
        return { ...d, notes: next.notes, references: next.mentions, citations: next.citations, externalIds: next.externalIds ?? d.externalIds };
      }),
  };
}
