"use client";

import { findNotesAction } from "@/app/admin/picker-action";
import { RecordPanel } from "@/components/admin/record-panel/record-panel";
import { mentionPanelKey, withPanel } from "@/lib/shows/draft-panels";
import { Cite } from "./cite";
import { useEditor } from "./editor-context";

/**
 * The record panel of the show, a set, a segment or an entry, by the record's key in the draft.
 * A stored mention's cite mark cites the mention's own record (its panel `ref-<id>`, HSA-358), and
 * "Attach a note from elsewhere" searches the stored notes. `changesLabel` ("Changes to this set")
 * opens the History tab filtered to the record (HSA-357).
 */
export function ShowPanel({ recordKey, name, changesLabel }: { recordKey: string; name: string; changesLabel: string }) {
  const { doc, update, marks, pending, panelFacts, referenceKinds, openHistory, linkSystems } = useEditor();
  const panel = doc.panels[recordKey];
  return (
    <RecordPanel
      name={name}
      changesLabel={changesLabel}
      onChanges={() => openHistory(panel ? { id: panel.entityId, name } : null)}
      panel={panel}
      facts={panelFacts[recordKey]}
      referenceKinds={referenceKinds}
      // The record's outside IDs are edited in the draft (HSA-360).
      linkSystems={linkSystems}
      marks={marks}
      pending={pending}
      update={(change) => update((d) => withPanel(d, recordKey, change))}
      mentionCite={(mention, title) => (doc.panels[mentionPanelKey(mention)] ? <Cite recordKey={mentionPanelKey(mention)} name={title} aspect={null} /> : null)}
      findNotes={async (q) => {
        const result = await findNotesAction({ q, showId: doc.showId });
        return result.ok ? result.data : result.error.message;
      }}
    />
  );
}
