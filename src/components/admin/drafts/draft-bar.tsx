"use client";

import { useState } from "react";
import { EvidenceDisclosure } from "@/components/admin/drafts/evidence-disclosure";
import { BUTTON_CLASS } from "@/components/admin/ui/styles";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { EvidenceChoice } from "@/lib/evidence-choice";

interface Props {
  count: number;
  /** True while the draft holds changes that build no edit yet (a credit with no person): Discard and Review stay on. */
  unsaved?: boolean;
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
export function DraftBar({ count, unsaved = false, choice, onChoice, recent, pending, reviewing, onDiscard, onSaveOne, onReview }: Props) {
  const [confirming, setConfirming] = useState(false);
  const waiting = count > 0 || unsaved;
  return (
    <div role="region" aria-label="Unsaved changes" className="flex flex-wrap items-center gap-2 split:flex-nowrap">
      <EvidenceDisclosure compact choice={choice} onChoice={onChoice} recent={recent} covers="for the draft" note="The draft names its evidence once. The choice stays until you change it." />
      <div className="flex flex-wrap items-center gap-2 split:flex-nowrap split:[&>*]:shrink-0 split:max-xl:[&>button]:px-3">
        {/* From 900 to 1279 px "unsaved" is for a screen reader only, so the top bar stays one line. */}
        <p className="whitespace-nowrap font-semibold">
          {count === 0 ? (unsaved ? "Some" : "No") : count}
          <span className="split:max-xl:sr-only"> unsaved</span> {count === 1 ? "change" : "changes"}
        </p>
        {confirming ? (
          <>
            <button type="button" disabled={pending} className={BUTTON_CLASS.danger} onClick={() => (setConfirming(false), onDiscard())}>
              {count === 0 ? "Yes, discard the changes" : `Yes, discard ${count} ${count === 1 ? "change" : "changes"}`}
            </button>
            <button type="button" className={BUTTON_CLASS.secondary} onClick={() => setConfirming(false)}>
              Keep the draft
            </button>
          </>
        ) : (
          <button type="button" disabled={pending || !waiting} className={BUTTON_CLASS.secondary} onClick={() => setConfirming(true)}>
            Discard
          </button>
        )}
        {count === 1 && onSaveOne ? (
          <button type="button" disabled={pending || confirming} className={BUTTON_CLASS.save} onClick={onSaveOne}>
            {pending ? "Saving…" : "Save 1 change"}
          </button>
        ) : (
          <button type="button" disabled={pending || !waiting || reviewing || confirming} className={BUTTON_CLASS.primary} onClick={onReview}>
            Review and save
          </button>
        )}
      </div>
    </div>
  );
}
