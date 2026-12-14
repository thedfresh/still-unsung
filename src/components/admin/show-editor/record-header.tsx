"use client";

import { useRouter } from "next/navigation";
import type { ReactNode, RefObject } from "react";
import { adminHref } from "@/lib/record-links";
import { SaveProblems } from "@/components/admin/save-problems";
import { Message } from "@/components/admin/ui/components";
import { BADGE_CLASS, BUTTON_CLASS } from "@/components/admin/ui/styles";
import type { ShowProposal } from "@/lib/data/changes/pending";
import type { ShowEditData } from "@/lib/shows/edit-types";
import { CopiedStatus, useCopy } from "@/components/admin/copy-button";
import { showReference } from "@/lib/data/labels/agent-reference";
import { choiceWords } from "@/components/admin/drafts/evidence-disclosure";
import { useEditor } from "./editor-context";
import { RecordHeader, type RecordMenu } from "@/components/admin/ui/record-header";
import { stepsLabel } from "@/lib/admin-index";
import type { IndexSteps } from "@/lib/data/index-steps";
import { RAIL_ID } from "./editor-rail";
import { PROPOSAL_DRAWER_ID, proposalNotice } from "./proposal-drawer";
import { ReviewPanel } from "./review-panel";
import type { useShowDraft } from "./use-show-draft";

/**
 * The editor's columns follow the width of the editor's own pane (a container query, HSA-451), not
 * the window. From 1236 px of pane (a 1400 px window with the list folded): three, the left and
 * right ones 300 px. From 900 px of pane (HSA-362): two, the left one 280 px, and the rail is a
 * drawer over the setlist. Narrower: one column. The drawer under the header lines up with the
 * setlist.
 */
export const COLUMNS_CLASS =
  "flex flex-col gap-6 @split:relative @split:grid @split:min-h-0 @split:flex-1 @split:grid-rows-[minmax(0,1fr)] @split:grid-cols-[17.5rem_minmax(0,1fr)] @split:gap-4 @editor:grid-cols-[18.75rem_minmax(0,1fr)_18.75rem]";
const DRAWER_CLASS =
  "flex max-h-[60dvh] flex-col gap-2 overflow-y-auto bg-paper py-2 @split:absolute @split:top-full @split:right-0 @split:left-[18.5rem] @split:z-40 @split:max-h-[70dvh] @split:rounded-card @split:border-2 @split:border-ink @split:p-3 @split:shadow-raised @editor:right-[19.75rem] @editor:left-[19.75rem]";

/** The button that opens the rail as a drawer, from 900 px of pane to the width of three columns. */
export interface RailToggle {
  open: boolean;
  onToggle: () => void;
}

interface Props {
  show: Pick<ShowEditData, "id" | "slug" | "title" | "stripe" | "publicHref" | "place">;
  /** The shows before and after this one in the index it was opened from (HSA-516). */
  steps: IndexSteps;
  showMenu: ShowMenuActions;
  draft: ReturnType<typeof useShowDraft>;
  rail: RailToggle;
  /** The rail's button, so the focus comes back to it when the drawer closes. */
  railButton: RefObject<HTMLButtonElement | null>;
  proposal: ProposalNotice;
  /** The drawer of problems, so the save bar can bring it into view. */
  drawerRef?: RefObject<HTMLDivElement | null>;
}

/** HSA-232: the notice of an agent's open proposals on this show, and their drawer while it is open. */
export interface ProposalNotice {
  proposals: ShowProposal[];
  open: boolean;
  onToggle: () => void;
  /** The drawer, shown under the record header while `open`. */
  drawer: ReactNode;
}

/** "An agent proposes 3 changes · View": the button opens the proposal drawer. Nothing shows without a proposal. */
function ProposalButton({ proposals, open, onToggle }: ProposalNotice) {
  if (proposals.length === 0) return null;
  return (
    <button type="button" aria-expanded={open} aria-controls={PROPOSAL_DRAWER_ID} className={`${BUTTON_CLASS.proposed} shrink-0`} onClick={onToggle}>
      {proposalNotice(proposals)} · {open ? "Hide" : "View"}
    </button>
  );
}

/** The rail's button: shown only where the rail is a drawer (two columns). */
function RailButton({ open, onToggle, buttonRef }: RailToggle & { buttonRef: RefObject<HTMLButtonElement | null> }) {
  return (
    <button ref={buttonRef} type="button" aria-expanded={open} aria-controls={RAIL_ID} className={`${BUTTON_CLASS.secondary} shrink-0 @max-split:hidden @editor:hidden`} onClick={onToggle}>
      Old site · Public page · Stored facts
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
 * The Show ⋯ menu, the record header's one menu (HSA-355, HSA-516): cite the whole show, its
 * public page, its history and its own changes, the place, the reference an agent's tools take,
 * and its delete (HSA-393). A show has no merge. "Copied" says that the copy worked.
 */
function useShowMenu(show: Pick<ShowEditData, "id" | "slug" | "place" | "publicHref">, actions: ShowMenuActions): RecordMenu {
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

/** The problems and conflicts the header's drawer shows. The review's own errors show in the modal: the drawer behind it does not repeat them. */
export function drawerProblems(draft: Props["draft"]) {
  const reviewing = draft.reviewing && draft.changes.length > 0;
  return {
    problems: reviewing ? draft.problems.filter((message) => !draft.review.messages.includes(message)) : draft.problems,
    conflicts: reviewing ? draft.conflicts.filter((conflict) => !draft.review.conflicts.includes(conflict)) : draft.conflicts,
  };
}

/** A previous or next link's hover words: the draft stays. */
const DRAFT_STAYS = "Your unsaved changes stay in this show's draft on the server. It opens again when you come back.";

/**
 * The show's record header: the one record header (HSA-516) with the show's band stripe, its band,
 * the notice of an agent's proposal, the rail's button, the previous and next shows of the index
 * and the show's ⋯ menu. The links never wait: they keep the draft on the server before they
 * open the other show. The draft's count, evidence, Discard and save are in the save bar.
 * Problems, conflicts and the review open in a drawer under it, over the setlist.
 */
export function ShowHeader({ show, steps, showMenu, draft, rail, railButton, proposal, drawerRef }: Props) {
  const count = draft.changes.length;
  const reviewing = draft.reviewing && count > 0;
  const proposing = proposal.open && proposal.proposals.length > 0;
  const { problems, conflicts } = drawerProblems(draft);
  const drawer = draft.draftProblem !== null || problems.length > 0 || conflicts.length > 0 || proposing;
  const band = draft.doc.show.bandLabel;
  const menu = useShowMenu(show, showMenu);
  return (
    <div className="relative z-30 border-b-2 border-line bg-paper">
      <RecordHeader
        inset={false}
        compact
        kind="Show"
        name={show.title}
        stripe={show.stripe}
        tools={
          <>
            {band ? <span className={`${BADGE_CLASS.neutral} max-w-40 shrink-0 truncate`}>{band}</span> : null}
            <ProposalButton {...proposal} />
            <RailButton open={rail.open} onToggle={rail.onToggle} buttonRef={railButton} />
          </>
        }
        steps={{ ...steps, label: stepsLabel("/admin/shows"), noun: "show", hover: DRAFT_STAYS, onLeave: draft.keep }}
        menu={menu}
      />
      {drawer ? (
        <div ref={drawerRef} tabIndex={-1} className={`${DRAWER_CLASS} focus:outline-none`}>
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
    </div>
  );
}
