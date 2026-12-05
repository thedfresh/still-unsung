"use client";

import { findNotesAction } from "@/app/admin/picker-action";
import { RecordPanel } from "@/components/admin/record-panel/record-panel";
import { mentionPanelKey, withPanel } from "@/lib/shows/draft-panels";
import { Cite } from "./cite";
import { useEditor } from "./editor-context";

/**
 * The record panel of the show, a set, a segment or an entry, by the record's key in the draft.
 * A stored mention's cite mark cites the mention's own record (its panel `ref-<id>`, HSA-358), and
 * "Attach a note from elsewhere" searches the stored notes.
 */
export function ShowPanel({ recordKey, name, changesHeading }: { recordKey: string; name: string; changesHeading?: string }) {
  const { doc, update, marks, pending, unsaved, panelFacts, referenceKinds, leave } = useEditor();
  return (
    <RecordPanel
      name={name}
      changesHeading={changesHeading}
      panel={doc.panels[recordKey]}
      facts={panelFacts[recordKey]}
      referenceKinds={referenceKinds}
      marks={marks}
      pending={pending}
      unsaved={unsaved}
      leave={leave}
      update={(change) => update((d) => withPanel(d, recordKey, change))}
      mentionCite={(mention, title) => (doc.panels[mentionPanelKey(mention)] ? <Cite recordKey={mentionPanelKey(mention)} name={title} aspect={null} /> : null)}
      findNotes={async (q) => {
        const result = await findNotesAction({ q, showId: doc.showId });
        return result.ok ? result.data : result.error.message;
      }}
    />
  );
}
