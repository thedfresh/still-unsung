"use client";

import { EntryMenu as SharedEntryMenu } from "@/components/admin/record-panel/entry-menu";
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
 * panel ends with the entry's record footer (HSA-358): the public mark and the page text.
 */
export function EntryMenu({ entry, name }: { entry: Entry | undefined; name: string }) {
  const { pending, update } = useEditor();
  if (!entry || entry.id === null || entry.removed) return null;
  return (
    <SharedEntryMenu
      name={name}
      disabled={pending}
      panel={(close) => (
        <>
          <ShowPanel recordKey={entry.key} name={name} changesLabel="Changes to this entry" />
          <RecordFooter name={name} value={pageOf(entry)} onChange={(patch) => update((d) => patchEntryPage(d, entry.key, patch))}>
            <button type="button" className="underline" onClick={close}>
              Close the notes, mentions and changes of {name}
            </button>
          </RecordFooter>
        </>
      )}
    />
  );
}
