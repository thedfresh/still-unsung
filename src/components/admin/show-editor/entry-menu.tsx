"use client";

import { EntryMenu as SharedEntryMenu, type EntryPanel } from "@/components/admin/record-panel/entry-menu";
import type { MenuItem } from "@/components/admin/ui/row-menu";
import type { PanelFields } from "@/lib/records/edit-types";
import { pageOf, patchEntryPage } from "@/lib/shows/draft-entry-page";
import { useEditor } from "./editor-context";
import { RecordFooter } from "./record-footer";
import { ShowPanel } from "./show-panel";

/** A stored entry of the show, as the menu needs it: its key in the draft, whether it saved, its page text and public mark. */
interface Entry extends Partial<PanelFields> {
  key: string;
  id: number | null;
  removed?: boolean;
}

/**
 * The ⋯ menu at the end of an entry's line (HSA-352): a bill row, a lineup entry (show, set or
 * row level) or a singer entry, on the shared `EntryMenu`. Only a stored entry has a panel, so a
 * new or removed entry has no menu. In a line that wraps, the panel takes a line of its own. The
 * panel ends with the entry's record footer (HSA-358): the public mark and the page text. A
 * recording row (HSA-360) uses it too, with its own changes label and its own page-text patch, and
 * a passage covered and a rendition of a row (HSA-372), with their own actions.
 */
export function EntryMenu({
  entry,
  name,
  changesLabel = "Changes to this entry",
  onPageChange,
  actions = [],
}: {
  entry: Entry | undefined;
  name: string;
  changesLabel?: string;
  onPageChange?: (patch: Partial<PanelFields>) => void;
  /** The entry's own actions before its panel (a passage covered: Move up, Move down; HSA-372). A new entry shows only these. */
  actions?: MenuItem[];
}) {
  const { pending } = useEditor();
  const panel = useShowEntryPanel(entry, name, changesLabel, onPageChange);
  if (!entry || entry.removed || (entry.id === null && actions.length === 0)) return null;
  return <SharedEntryMenu name={name} disabled={pending} actions={actions} panel={panel} />;
}

/**
 * The record panel of a stored entry of the show, for its ⋯ menu: its notes, mentions and changes,
 * then its record footer. Null for a new or removed entry. A `ListRow` takes it as its `panel`.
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
