"use client";

import { RecordPanel } from "@/components/admin/record-panel/record-panel";
import { withPanel } from "@/lib/shows/draft-panels";
import { useEditor } from "./editor-context";

/** The record panel of the show, a set or a segment, by the record's key in the draft. */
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
    />
  );
}
