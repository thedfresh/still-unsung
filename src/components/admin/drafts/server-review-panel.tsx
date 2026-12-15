"use client";

import type { ReactNode } from "react";
import { ReadoutView } from "@/components/admin/readout-view";
import { SaveProblems } from "@/components/admin/save-problems";
import { Modal } from "@/components/admin/ui/modal";
import { BUTTON_CLASS } from "@/components/admin/ui/styles";
import type { ServerReview } from "./use-server-review";

interface Props {
  review: ServerReview;
  /** The Save button's words, for example "Save 3 changes". */
  saveLabel: string;
  onSave: () => void;
  onBack: () => void;
  /** What sits above the preview: the show editor's ticks. */
  children?: ReactNode;
}

/**
 * The review step of every editor: the server's preview of the draft as cards, then Save and
 * Back. Save applies exactly the preview shown, as one change.
 */
export function ServerReviewPanel({ review, saveLabel, onSave, onBack, children }: Props) {
  return (
    <Modal
      title="Review the changes"
      onClose={onBack}
      busy={review.pending}
      actions={
        <>
          <button type="button" data-autofocus disabled={!review.ready} className={BUTTON_CLASS.save} onClick={onSave}>
            {review.pending ? "Working…" : saveLabel}
          </button>
          <button type="button" disabled={review.pending} className={BUTTON_CLASS.secondary} onClick={onBack}>
            Back to editing
          </button>
        </>
      }
    >
      {children}
      <SaveProblems messages={review.messages} conflicts={review.conflicts} />
      <h3 className="font-semibold">What the save will do</h3>
      {review.readout ? (
        <>
          <p>The server made this preview from your draft. Save writes exactly this, as one change.</p>
          <ReadoutView readout={review.readout} />
        </>
      ) : (
        <p role="status">{review.pending ? "Making the preview…" : "No preview yet."}</p>
      )}
    </Modal>
  );
}
