"use client";

import { RecordPanel } from "@/components/admin/record-panel/record-panel";
import type { ChangeKind } from "@/lib/changes/draft-change";
import { patchPanel, type LyricsEditData } from "@/lib/lyrics/draft";
import type { LyricsDraft } from "./use-lyrics-draft";

/**
 * The shared record panel of one record of the lyric page, tied to the page's draft: a version, a
 * place or a passage (HSA-370). Notes, mentions and recent changes; a new record has none until it saves.
 */
export function LyricRecordPanel({ data, draft, recordKey, name, changesHeading, marks, locked }: { data: LyricsEditData; draft: LyricsDraft; recordKey: string; name: string; changesHeading: string; marks: ReadonlyMap<string, ChangeKind>; locked: boolean }) {
  return (
    <RecordPanel
      name={name}
      changesHeading={changesHeading}
      panel={draft.doc.panels[recordKey]}
      facts={data.panels[recordKey]?.facts}
      referenceKinds={data.referenceKinds}
      marks={marks}
      pending={locked}
      unsaved={draft.changes.length > 0}
      update={(change) => draft.update((d) => patchPanel(d, recordKey, change))}
      leave={draft.keep}
    />
  );
}
