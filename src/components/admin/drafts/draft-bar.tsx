"use client";

import { useState } from "react";
import { EvidencePicker } from "@/components/admin/evidence-picker";
import { BUTTON_CLASS } from "@/components/admin/ui/styles";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { EvidenceChoice } from "@/lib/evidence-choice";

/** The draft's evidence in words: on the top bar, and in the review from 900 to 1279 px. */
export const choiceWords = (choice: EvidenceChoice) =>
  choice.kind === "own" ? "my own knowledge" : choice.kind === "recent" ? "a recent choice" : "a source, recording or contributor";

interface Props {
  count: number;
  choice: EvidenceChoice;
  onChoice: (choice: EvidenceChoice) => void;
  recent: RecentEvidence[];
  pending: boolean;
  reviewing: boolean;
  onDiscard: () => void;
  /** Save the one change straight from the bar. Without it, every draft goes through review. */
  onSaveOne?: () => void;
  onReview: () => void;
}

/**
 * The draft's part of the top bar: how many changes wait, the evidence for the whole draft,
 * Discard, and the way to save. A draft of one change saves from here. Others go through review.
 * The evidence opens under the bar.
 */
export function DraftBar({ count, choice, onChoice, recent, pending, reviewing, onDiscard, onSaveOne, onReview }: Props) {
  const [confirming, setConfirming] = useState(false);
  return (
    <div role="region" aria-label="Unsaved changes" className="flex flex-wrap items-center gap-2 split:flex-nowrap">
      <details className="relative">
        <summary className="flex min-h-11 cursor-pointer items-center gap-1 rounded-control px-2 text-small">
          {/* From 900 to 1279 px the bar says only "Evidence"; the review names the choice (HSA-362). */}
          <span className="font-semibold">
            Evidence<span className="split:max-xl:hidden"> for the draft:</span>
          </span>
          <span className="max-w-40 truncate split:max-xl:hidden" title={choiceWords(choice)}>
            {choiceWords(choice)}
          </span>
        </summary>
        <div className="absolute right-0 z-40 mt-1 flex w-96 max-w-[90vw] flex-col gap-2 rounded-card border-2 border-ink bg-paper p-3 shadow-raised">
          <p>The draft names its evidence once. The choice stays until you change it.</p>
          <EvidencePicker value={choice} onChange={onChoice} recent={recent} />
        </div>
      </details>
      <div className="flex flex-wrap items-center gap-2 split:flex-nowrap split:[&>*]:shrink-0 split:max-xl:[&>button]:px-3">
        {/* From 900 to 1279 px "unsaved" is for a screen reader only, so the top bar stays one line. */}
        <p className="whitespace-nowrap font-semibold">
          {count === 0 ? "No" : count}
          <span className="split:max-xl:sr-only"> unsaved</span> {count === 1 ? "change" : "changes"}
        </p>
        {confirming ? (
          <>
            <button type="button" disabled={pending} className={BUTTON_CLASS.danger} onClick={() => (setConfirming(false), onDiscard())}>
              Yes, discard {count} {count === 1 ? "change" : "changes"}
            </button>
            <button type="button" className={BUTTON_CLASS.secondary} onClick={() => setConfirming(false)}>
              Keep the draft
            </button>
          </>
        ) : (
          <button type="button" disabled={pending || count === 0} className={BUTTON_CLASS.secondary} onClick={() => setConfirming(true)}>
            Discard
          </button>
        )}
        {count === 1 && onSaveOne ? (
          <button type="button" disabled={pending || confirming} className={BUTTON_CLASS.save} onClick={onSaveOne}>
            {pending ? "Saving…" : "Save 1 change"}
          </button>
        ) : (
          <button type="button" disabled={pending || count === 0 || reviewing || confirming} className={BUTTON_CLASS.primary} onClick={onReview}>
            Review and save
          </button>
        )}
      </div>
    </div>
  );
}
