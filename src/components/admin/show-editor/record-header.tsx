"use client";

import { useRouter } from "next/navigation";
import type { ReactNode, RefObject } from "react";
import { adminHref } from "@/lib/record-links";
import { SaveProblems } from "@/components/admin/save-problems";
import { Message } from "@/components/admin/ui/components";
import { BUTTON_CLASS } from "@/components/admin/ui/styles";
import type { ShowProposal } from "@/lib/data/changes/pending";
import type { ShowEditData } from "@/lib/shows/edit-types";
import { CopiedStatus, useCopy } from "@/components/admin/copy-button";
import { showReference } from "@/lib/data/labels/agent-reference";
import { choiceWords } from "@/components/admin/drafts/evidence-disclosure";
import { useEditor } from "./editor-context";
import type { RecordMenu } from "@/components/admin/ui/record-header";
import { PROPOSAL_DRAWER_ID, proposalNotice } from "./proposal-drawer";
import { ReviewPanel } from "./review-panel";
import type { useShowDraft } from "./use-show-draft";

type Draft = ReturnType<typeof useShowDraft>;

/** HSA-232: the notice of an agent's open proposals on this show, and their drawer while it is open. */
export interface ProposalNotice {
  proposals: ShowProposal[];
  open: boolean;
  onToggle: () => void;
  /** The drawer, shown at the top of the panel while `open`. */
  drawer: ReactNode;
}

/** "An agent proposes 3 changes · View": the button in the panel's header opens the proposal drawer. Nothing shows without a proposal. */
export function ProposalButton({ proposals, open, onToggle }: ProposalNotice) {
  if (proposals.length === 0) return null;
  return (
    <button type="button" aria-expanded={open} aria-controls={PROPOSAL_DRAWER_ID} className={`${BUTTON_CLASS.proposed} shrink-0`} onClick={onToggle}>
      {proposalNotice(proposals)} · {open ? "Hide" : "View"}
    </button>
  );
}

/** What the Show ⋯ menu asks the editor to do: open the show's cite form, its history, its own changes, or its delete. */
export interface ShowMenuActions {
  onCite: () => void;
  /** Open the History tab on every change to the show and its parts. */
  onHistory: () => void;
  /** Open the History tab on the changes to the show's own record. */
  onChanges: () => void;
  /** Open the review of the show's delete (HSA-393). */
  onDelete: () => void;
  /** The menu's button, so the focus comes back to it when the cite form closes. */
  buttonRef: RefObject<HTMLButtonElement | null>;
}

/**
 * The Show ⋯ menu, the panel header's one menu (HSA-355, HSA-516): cite the whole show, its
 * public page, its history and its own changes, the place, the reference an agent's tools take,
 * and its delete (HSA-393). A show has no merge. "Copied" says that the copy worked.
 */
export function useShowMenu(show: Pick<ShowEditData, "id" | "slug" | "place" | "publicHref">, actions: ShowMenuActions): RecordMenu {
  const { doc, pending } = useEditor();
  const { said, copy } = useCopy();
  const router = useRouter();
  const reference = showReference(show);
  const placeHref = show.place ? adminHref("Place", show.place.id) : null;
  return {
    noun: "show",
    onCite: doc.panels.show ? actions.onCite : undefined,
    publicHref: show.publicHref,
    onHistory: actions.onHistory,
    onChanges: actions.onChanges,
    more: [
      // The place of the show: the list's rows no longer carry this link (HSA-439). The draft stays on the server.
      ...(placeHref ? [{ label: "Open the place", onSelect: () => router.push(placeHref) }] : []),
      { label: `Copy reference: ${reference}`, onSelect: () => copy(reference) },
    ],
    onDelete: actions.onDelete,
    status: <CopiedStatus said={said} />,
    disabled: pending,
    buttonRef: actions.buttonRef,
  };
}

/** The problems and conflicts the panel's notices show. The review's own errors show in the modal: the notices behind it do not repeat them. */
export function drawerProblems(draft: Draft) {
  const reviewing = draft.reviewing && draft.changes.length > 0;
  return {
    problems: reviewing ? draft.problems.filter((message) => !draft.review.messages.includes(message)) : draft.problems,
    conflicts: reviewing ? draft.conflicts.filter((conflict) => !draft.review.conflicts.includes(conflict)) : draft.conflicts,
  };
}

/** A previous or next link's hover words: the draft stays. */
export const DRAFT_STAYS = "Your unsaved changes stay in this show's draft on the server. It opens again when you come back.";

/**
 * The notices at the top of the show's panel (HSA-533): the draft's problems and conflicts, the
 * agent's proposal while its drawer is open, and the review of the draft. The save bar's "Show
 * problems" brings them into view (`drawerRef`).
 */
export function ShowNotices({ draft, proposal, drawerRef }: { draft: Draft; proposal: ProposalNotice; drawerRef: RefObject<HTMLDivElement | null> }) {
  const reviewing = draft.reviewing && draft.changes.length > 0;
  const proposing = proposal.open && proposal.proposals.length > 0;
  const { problems, conflicts } = drawerProblems(draft);
  const notices = draft.draftProblem !== null || problems.length > 0 || conflicts.length > 0 || proposing;
  return (
    <>
      {notices ? (
        <div ref={drawerRef} tabIndex={-1} className="flex scroll-mt-4 flex-col gap-2 focus:outline-none">
          {draft.draftProblem ? <Message tone="error">{draft.draftProblem}</Message> : null}
          <SaveProblems messages={problems} conflicts={conflicts} />
          {proposing ? proposal.drawer : null}
        </div>
      ) : null}
      {reviewing ? (
        <ReviewPanel
          evidence={choiceWords(draft.choice)}
          changes={draft.changes}
          ticked={draft.ticked}
          onToggle={draft.toggle}
          conflicts={draft.proposalConflicts}
          onSettle={draft.settle}
          review={draft.review}
          onSave={draft.saveReviewed}
          onBack={draft.closeReview}
        />
      ) : null}
    </>
  );
}
