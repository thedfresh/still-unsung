"use client";

import { EvidencePicker } from "@/components/admin/evidence-picker";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { EvidenceChoice } from "@/lib/evidence-choice";

/** The evidence in words: on the top bar, in the review from 900 to 1279 px, and in the list save bar. */
export const choiceWords = (choice: EvidenceChoice) =>
  choice.kind === "own" ? "my own knowledge" : choice.kind === "recent" ? "a recent choice" : "a source, recording or contributor";

interface Props {
  choice: EvidenceChoice;
  onChoice: (choice: EvidenceChoice) => void;
  recent: RecentEvidence[];
  /** What the evidence covers, after "Evidence": " for the draft:". From 900 to 1279 px the bar says only "Evidence" (HSA-362). */
  covers: string;
  /** The line over the picker. */
  note: string;
  /** The picker's legend, when it differs from the default. */
  legend?: string;
  /** Where the picker opens: below the bar (the top bar) or above it (a bar at the foot of the window). */
  opens?: "below" | "above";
  /**
   * From 900 to 1279 px, say only "Evidence" (HSA-362). Only for a bar whose review names the
   * choice (the draft bar). A bar that saves at once (a list) always names its choice.
   */
  compact?: boolean;
}

/**
 * The evidence choice of a bar, as a disclosure: the summary names the choice, and the picker opens
 * beside it. The draft bar and the evidence-only bar both use it (HSA-435), so the two never differ.
 */
export function EvidenceDisclosure({ choice, onChoice, recent, covers, note, legend, opens = "below", compact = false }: Props) {
  const hideMid = compact ? " split:max-xl:hidden" : "";
  const place = opens === "above" ? "bottom-full left-0 mb-1 max-h-[70dvh] overflow-y-auto" : "right-0 mt-1";
  return (
    <details className="relative">
      <summary className="flex min-h-11 cursor-pointer items-center gap-1 rounded-control px-2 text-small">
        <span className="font-semibold">
          Evidence<span className={hideMid.trim() || undefined}> {covers}:</span>
        </span>
        <span className={`max-w-40 truncate${hideMid}`} title={choiceWords(choice)}>
          {choiceWords(choice)}
        </span>
      </summary>
      <div className={`absolute z-40 flex w-96 max-w-[90vw] flex-col gap-2 rounded-card border-2 border-ink bg-paper p-3 shadow-raised ${place}`}>
        <p>{note}</p>
        <EvidencePicker value={choice} onChange={onChoice} recent={recent} legend={legend} />
      </div>
    </details>
  );
}
