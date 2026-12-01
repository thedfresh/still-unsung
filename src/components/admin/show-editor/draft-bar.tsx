"use client";

import { useState } from "react";
import { EvidencePicker } from "@/components/admin/evidence-picker";
import { BUTTON_CLASS } from "@/components/admin/ui/styles";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { EvidenceChoice } from "@/lib/evidence-choice";

const choiceWords = (choice: EvidenceChoice) =>
  choice.kind === "own" ? "my own knowledge" : choice.kind === "recent" ? "a recent choice" : "a source, recording or contributor";

interface Props {
  count: number;
  choice: EvidenceChoice;
  onChoice: (choice: EvidenceChoice) => void;
  recent: RecentEvidence[];
  pending: boolean;
  reviewing: boolean;
  onDiscard: () => void;
  /** Save the one change straight from the bar. */
  onSaveOne: () => void;
  onReview: () => void;
}

/**
 * The bar at the bottom of the editor: how many changes wait, the evidence for the whole draft,
 * Discard, and the way to save. A draft of one change saves from here. Others go through review.
 */
export function DraftBar({ count, choice, onChoice, recent, pending, reviewing, onDiscard, onSaveOne, onReview }: Props) {
  const [confirming, setConfirming] = useState(false);
  return (
    <div role="region" aria-label="Unsaved changes" className="flex flex-col gap-2 border-t border-line bg-paper py-2">
      <div className="flex flex-wrap items-center gap-3">
        <p className="font-semibold">{count === 0 ? "No unsaved changes" : `${count} unsaved ${count === 1 ? "change" : "changes"}`}</p>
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
        {count === 1 ? (
          <button type="button" disabled={pending || confirming} className={BUTTON_CLASS.save} onClick={onSaveOne}>
            {pending ? "Saving…" : "Save 1 change"}
          </button>
        ) : (
          <button type="button" disabled={pending || count === 0 || reviewing || confirming} className={BUTTON_CLASS.primary} onClick={onReview}>
            Review and save
          </button>
        )}
      </div>
      <details className="rounded-card border border-line bg-surface p-2">
        <summary className="min-h-11 cursor-pointer py-2 font-semibold">Evidence for the draft: {choiceWords(choice)}</summary>
        <div className="mt-2 flex flex-col gap-2">
          <p>The draft names its evidence once. The choice stays until you change it.</p>
          <EvidencePicker value={choice} onChange={onChoice} recent={recent} />
        </div>
      </details>
    </div>
  );
}
