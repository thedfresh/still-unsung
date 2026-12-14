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
  /**
   * Where the bar is: at the top of a page (narrow, the default), at the foot of the window (the
   * save bar, which has room), or at the foot of a record panel (HSA-527). A panel can be narrower
   * than the bar, so there the bar wraps onto a second line.
   */
  place?: "top" | "foot" | "panel";
  /** The Discard button's words when Discard drops only part of the count: "Discard the lyric changes". */
  discardLabel?: string;
  /**
   * False when Discard would drop nothing although the count is not 0: the lyric page opened from a
   * show, with changes only on the show (HSA-517). Discard is then off.
   */
  discardable?: boolean;
}

/** "Discard the lyric changes" → "Yes, discard the lyric changes". */
const yesTo = (label: string) => `Yes, ${label.charAt(0).toLowerCase()}${label.slice(1)}`;

/**
 * The draft's part of the top bar: how many changes wait, the evidence for the whole draft,
 * Discard, and the way to save. A draft of one change saves from here. Others go through review.
 * The evidence opens under the bar.
 */
export function DraftBar({ count, unsaved = false, choice, onChoice, recent, pending, reviewing, onDiscard, onSaveOne, onReview, place = "top", discardLabel, discardable = true }: Props) {
  const [confirming, setConfirming] = useState(false);
  const waiting = count > 0 || unsaved;
  const foot = place !== "top";
  // A panel is about 600 px wide at 1080 px, and the bar with the Discard question is wider: it wraps there.
  const oneLine = place === "panel" ? "" : "split:flex-nowrap";
  const noShrink = place === "panel" ? "" : "split:[&>*]:shrink-0";
  return (
    <div role="region" aria-label="Unsaved changes" className={`flex flex-wrap items-center gap-2 ${oneLine}`}>
      <EvidenceDisclosure compact={!foot} opens={foot ? "above" : "below"} choice={choice} onChoice={onChoice} recent={recent} covers="for the draft" note="The draft names its evidence once. The choice stays until you change it." />
      <div className={`flex flex-wrap items-center gap-2 ${oneLine} ${noShrink} ${foot ? "ml-auto" : "split:max-xl:[&>button]:px-3"}`}>
        {/* From 900 to 1279 px "unsaved" is for a screen reader only, so a top bar stays one line. The save bar at the foot has room. */}
        {/* A change waits: the words turn the unsaved green (HSA-527). None waits: quiet ink. */}
        <p className={`whitespace-nowrap ${waiting ? "font-semibold text-unsaved" : "text-ground-muted"}`}>
          {count === 0 ? (unsaved ? "Some" : "No") : count}
          <span className={foot ? undefined : "split:max-xl:sr-only"}> unsaved</span> {count === 1 ? "change" : "changes"}
        </p>
        {confirming ? (
          <>
            <button type="button" disabled={pending} className={BUTTON_CLASS.danger} onClick={() => (setConfirming(false), onDiscard())}>
              {discardLabel ? yesTo(discardLabel) : count === 0 ? "Yes, discard the changes" : `Yes, discard ${count} ${count === 1 ? "change" : "changes"}`}
            </button>
            <button type="button" className={BUTTON_CLASS.secondary} onClick={() => setConfirming(false)}>
              Keep the draft
            </button>
          </>
        ) : (
          <button type="button" disabled={pending || !waiting || !discardable} className={BUTTON_CLASS.secondary} onClick={() => setConfirming(true)}>
            {discardLabel ?? "Discard"}
          </button>
        )}
        {count === 1 && onSaveOne ? (
          <button type="button" disabled={pending || confirming} className={BUTTON_CLASS.save} onClick={onSaveOne}>
            {pending ? "Saving…" : "Save 1 change"}
          </button>
        ) : (
          <button type="button" disabled={pending || !waiting || reviewing || confirming} className={BUTTON_CLASS.save} onClick={onReview}>
            Review and save
          </button>
        )}
      </div>
    </div>
  );
}
