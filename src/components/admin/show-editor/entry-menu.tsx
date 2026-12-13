"use client";

import type { EntryPanel } from "@/components/admin/record-panel/entry-menu";
import type { PanelFields } from "@/lib/records/edit-types";
import { pageOf, patchEntryPage } from "@/lib/shows/draft-entry-page";
import { useEditor } from "./editor-context";
import { RecordFooter } from "./record-footer";
import { ShowPanel } from "./show-panel";

/** A stored entry of the show, as the panel needs it: its key in the draft, whether it saved, its page text and public mark. */
interface Entry extends Partial<PanelFields> {
  key: string;
  id: number | null;
  removed?: boolean;
}

/**
 * The record panel of a stored entry of the show (HSA-352), for the ⋯ menu of its `ListRow`
 * (HSA-512): a bill row, a lineup entry (show, set or row level), a singer entry, a recording
 * (HSA-360), a passage covered or a rendition (HSA-372). Its notes, mentions and changes, then its
 * record footer (HSA-358): the public mark and the page text. Null for a new or removed entry,
 * which has no panel. A recording gives its own changes label and its own page-text patch.
 */
export function useShowEntryPanel(entry: Entry | undefined, name: string, changesLabel = "Changes to this entry", onPageChange?: (patch: Partial<PanelFields>) => void): EntryPanel {
  const { update } = useEditor();
  if (!entry || entry.removed || entry.id === null) return null;
  const onChange = onPageChange ?? ((patch: Partial<PanelFields>) => update((d) => patchEntryPage(d, entry.key, patch)));
  return (
    <>
      <ShowPanel recordKey={entry.key} name={name} changesLabel={changesLabel} />
      <RecordFooter name={name} value={pageOf(entry)} onChange={onChange} />
    </>
  );
}
