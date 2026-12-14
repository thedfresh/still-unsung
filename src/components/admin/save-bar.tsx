"use client";

import type { ReactNode } from "react";
import { DraftBar } from "@/components/admin/drafts/draft-bar";
import { EvidenceDisclosure } from "@/components/admin/drafts/evidence-disclosure";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { EvidenceChoice } from "@/lib/evidence-choice";

/** Room an editor adds under its record pane, so a bar never hides the last control. */
export const SAVE_BAR_ROOM = "pb-20";

/** The frame of every bar at the foot of the window (HSA-434): fixed, the full width of the window. */
function BarFrame({ children }: { children: ReactNode }) {
  return <div className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-line bg-paper px-4 py-2 shadow-raised">{children}</div>;
}

interface Props {
  count: number;
  /** Changes wait that build no edit yet: the bar still lets the user discard or review. */
  unsaved?: boolean;
  /** How many problems the last save left, and the way to them: the notices scroll in the record pane, the bar does not. */
  problemCount?: number;
  onShowProblems?: () => void;
  choice: EvidenceChoice;
  onChoice: (choice: EvidenceChoice) => void;
  recent: RecentEvidence[];
  pending?: boolean;
  reviewing?: boolean;
  onDiscard: () => void;
  /** Saves a draft of one change at once. Without it, every draft goes through the review. */
  onSaveOne?: () => void;
  /** Opens the review modal (HSA-408). */
  onReview: () => void;
  /** The Discard button's words when Discard drops only part of the count (the lyric page opened from a show). */
  discardLabel?: string;
  /** False when Discard would drop nothing: the lyric page opened from a show, with changes only on the show. */
  discardable?: boolean;
}

/**
 * The shared save bar (HSA-434): the evidence picker, "N unsaved changes", Discard, and "Review
 * and save". In a record panel (HSA-527, `place="panel"`) it is the panel's foot. Elsewhere (the
 * show editor, the lyric page) it is fixed at the foot of the window, across its full width: an
 * editor that uses it there adds `SAVE_BAR_ROOM` to its record pane, so the bar never hides a control.
 */
export function SaveBar({ pending = false, reviewing = false, problemCount = 0, onShowProblems, place = "window", ...rest }: Props & { place?: "window" | "panel" }) {
  const Frame = place === "panel" ? PanelFoot : BarFrame;
  return (
    <Frame>
      {problemCount > 0 && onShowProblems ? (
        <p role="alert" className="mb-1 flex flex-wrap items-center gap-2 text-small font-semibold text-danger">
          {problemCount} {problemCount === 1 ? "problem" : "problems"} with the last save.
          <button type="button" className="inline-flex min-h-11 items-center underline underline-offset-2" onClick={onShowProblems}>
            Show {problemCount === 1 ? "it" : "them"}
          </button>
        </p>
      ) : null}
      <DraftBar place={place === "panel" ? "panel" : "foot"} pending={pending} reviewing={reviewing} {...rest} />
    </Frame>
  );
}

/** The save bar as a record panel's foot (HSA-527): in the flow, under the panel's cards. */
function PanelFoot({ children }: { children: ReactNode }) {
  return <div data-save-bar="panel">{children}</div>;
}

interface EvidenceOnlyProps {
  choice: EvidenceChoice;
  onChoice: (choice: EvidenceChoice) => void;
  recent: RecentEvidence[];
  /** What the evidence covers, after "Evidence": " for every change on this list:". */
  covers: string;
  note: string;
  legend: string;
}

/**
 * The bar of a page with no draft (HSA-435: a catalogue list): each action saves at once, so the
 * bar holds only the one evidence choice that every change names. Same frame and same disclosure
 * as `SaveBar`; the picker opens above it.
 */
export function EvidenceOnlyBar({ choice, onChoice, recent, covers, note, legend }: EvidenceOnlyProps) {
  return (
    <BarFrame>
      <div role="region" aria-label="Evidence">
        <EvidenceDisclosure choice={choice} onChoice={onChoice} recent={recent} covers={covers} note={note} legend={legend} opens="above" />
      </div>
    </BarFrame>
  );
}
