"use client";

import { DraftBar } from "@/components/admin/drafts/draft-bar";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { EvidenceChoice } from "@/lib/evidence-choice";

interface Props {
  count: number;
  choice: EvidenceChoice;
  onChoice: (choice: EvidenceChoice) => void;
  recent: RecentEvidence[];
  pending?: boolean;
  reviewing?: boolean;
  onDiscard: () => void;
  /** Opens the review modal (HSA-408). */
  onReview: () => void;
}

/**
 * The shared save bar of the admin frame (HSA-434): fixed at the foot of the window, right of the
 * rail. It holds the evidence picker, "N unsaved changes", Discard, and "Review and save". An
 * editor that uses it adds bottom room to its record pane, so the bar never hides a control.
 * No editor uses it yet.
 */
export function SaveBar({ pending = false, reviewing = false, ...rest }: Props) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-line bg-paper px-4 py-2 shadow-raised left-[var(--spacing-rail)]">
      <DraftBar pending={pending} reviewing={reviewing} {...rest} />
    </div>
  );
}
