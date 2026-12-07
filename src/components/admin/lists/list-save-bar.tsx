"use client";

import { EvidencePicker } from "@/components/admin/evidence-picker";
import { choiceWords } from "@/components/admin/drafts/draft-bar";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { EvidenceChoice } from "@/lib/evidence-choice";

export const LIST_EVIDENCE_LEGEND = "Evidence for every change on this list";

/**
 * The save bar of a list (HSA-435), fixed at the foot of the window like the shared save bar. A
 * list has no draft: each action saves at once. So the bar holds only the one evidence choice that
 * every change on the list names. The picker opens above the bar.
 */
export function ListSaveBar({ choice, onChoice, recent }: { choice: EvidenceChoice; onChoice: (choice: EvidenceChoice) => void; recent: RecentEvidence[] }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-line bg-paper px-4 py-2 shadow-raised left-[var(--spacing-rail)]">
      <div role="region" aria-label="Evidence">
        <details className="relative">
          <summary className="flex min-h-11 cursor-pointer items-center gap-2 rounded-control px-2 text-small">
            <span className="font-semibold">{LIST_EVIDENCE_LEGEND}:</span>
            <span className="truncate">{choiceWords(choice)}</span>
          </summary>
          <div className="absolute bottom-full left-0 z-40 mb-1 flex max-h-[70dvh] w-96 max-w-[90vw] flex-col gap-2 overflow-y-auto rounded-card border-2 border-ink bg-paper p-3 shadow-raised">
            <p>Each change on this list names its evidence. The choice stays until you change it.</p>
            <EvidencePicker value={choice} onChange={onChoice} recent={recent} legend={LIST_EVIDENCE_LEGEND} />
          </div>
        </details>
      </div>
    </div>
  );
}
