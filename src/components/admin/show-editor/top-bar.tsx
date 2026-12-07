"use client";

import Link from "next/link";
import type { ReactNode, RefObject } from "react";
import { SaveProblems } from "@/components/admin/save-problems";
import { Message } from "@/components/admin/ui/components";
import { BADGE_CLASS, BUTTON_CLASS } from "@/components/admin/ui/styles";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { ShowProposal } from "@/lib/data/changes/pending";
import type { ShowEditData } from "@/lib/shows/edit-types";
import { useCopy } from "@/components/admin/copy-button";
import { showReference } from "@/lib/data/labels/agent-reference";
import { choiceWords, DraftBar } from "@/components/admin/drafts/draft-bar";
import { useEditor } from "./editor-context";
import { MoreMenu, type MenuItem } from "@/components/admin/ui/row-menu";
import { RAIL_ID } from "./editor-rail";
import { PROPOSAL_DRAWER_ID, proposalNotice } from "./proposal-drawer";
import { ReviewPanel } from "./review-panel";
import { ShowNeighbours } from "./show-header";
import type { useShowDraft } from "./use-show-draft";

/**
 * The editor's columns. At 1280 px and wider: three, the left and right ones 300 px. From 900 to
 * 1279 px (HSA-362): two, the left one 280 px, and the rail is a drawer over the setlist. The
 * drawer under the top bar lines up with the setlist.
 */
export const COLUMNS_CLASS =
  "flex flex-col gap-6 split:relative split:grid split:min-h-0 split:flex-1 split:grid-rows-[minmax(0,1fr)] split:grid-cols-[17.5rem_minmax(0,1fr)] split:gap-4 xl:grid-cols-[18.75rem_minmax(0,1fr)_18.75rem]";
const DRAWER_CLASS =
  "flex max-h-[60dvh] flex-col gap-2 overflow-y-auto bg-paper py-2 split:absolute split:top-full split:right-0 split:left-[18.5rem] split:z-40 split:max-h-[70dvh] split:rounded-card split:border-2 split:border-ink split:p-3 split:shadow-raised xl:right-[19.75rem] xl:left-[19.75rem]";

/** The button that opens the rail as a drawer, from 900 to 1279 px. */
export interface RailToggle {
  open: boolean;
  onToggle: () => void;
}

interface Props {
  show: Pick<ShowEditData, "id" | "slug" | "title" | "neighbours" | "publicHref">;
  showMenu: ShowMenuActions;
  draft: ReturnType<typeof useShowDraft>;
  recent: RecentEvidence[];
  rail: RailToggle;
  /** The rail's button, so the focus comes back to it when the drawer closes. */
  railButton: RefObject<HTMLButtonElement | null>;
  proposal: ProposalNotice;
}

/** HSA-232: the notice of an agent's open proposals on this show, and their drawer while it is open. */
export interface ProposalNotice {
  proposals: ShowProposal[];
  open: boolean;
  onToggle: () => void;
  /** The drawer, shown under the top bar while `open`. */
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

/** The rail's button: shown only from 900 to 1279 px, where the rail is a drawer. */
function RailButton({ open, onToggle, buttonRef }: RailToggle & { buttonRef: RefObject<HTMLButtonElement | null> }) {
  return (
    <button
      ref={buttonRef}
      type="button"
      aria-expanded={open}
      aria-controls={RAIL_ID}
      className={`${BUTTON_CLASS.secondary} shrink-0 max-split:hidden xl:hidden split:max-xl:px-3`}
      onClick={onToggle}
    >
      Old site · Public page · Stored facts
    </button>
  );
}

/**
 * The public page link of the top bar. It opens in a new tab, so the draft stays open here. From
 * 900 to 1279 px it is in the rail's drawer only, so the top bar stays one line.
 */
function PublicLink({ href }: { href: string | null }) {
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noopener" className={`${BUTTON_CLASS.quiet} shrink-0 split:max-xl:hidden`}>
      Public page <span aria-hidden="true">↗</span>
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

/** What the Show ⋯ menu asks the editor to do: open the show's cite form, show its changes, or delete it. */
export interface ShowMenuActions {
  onCite: () => void;
  onChanges: () => void;
  /** Open the review of the show's delete (HSA-393). */
  onDelete: () => void;
  /** The menu's button, so the focus comes back to it when the cite form closes. */
  buttonRef: RefObject<HTMLButtonElement | null>;
}

/**
 * The Show ⋯ menu of the top bar (HSA-355): cite the whole show, copy the reference an agent's
 * tools take, the show's changes, and its delete (HSA-393). "Copied" says that the copy worked.
 */
function ShowMenu({ show, actions }: { show: Pick<ShowEditData, "id" | "slug">; actions: ShowMenuActions }) {
  const { doc, pending } = useEditor();
  const { said, copy } = useCopy();
  const reference = showReference(show);
  const items: MenuItem[] = [
    ...(doc.panels.show ? [{ label: "Cite the whole show…", onSelect: actions.onCite }] : []),
    { label: `Copy reference: ${reference}`, onSelect: () => copy(reference) },
    { label: "Changes to this show", onSelect: actions.onChanges },
    { label: "Delete this show…", onSelect: actions.onDelete },
  ];
  return (
    <span className="flex shrink-0 items-center gap-1">
      <MoreMenu name="the show" items={items} disabled={pending} buttonRef={actions.buttonRef} />
      {said ? (
        <span role="status" className="text-small">
          {said}
        </span>
      ) : null}
    </span>
  );
}

/**
 * The editor's top bar, one line on a wide screen, and sticky: where the show is, the show's
 * title and band, the shows before and after, the public page, and the draft's count, evidence,
 * Discard and save. Problems, conflicts and the review open in a drawer under it, over the
 * setlist.
 */
export function TopBar({ show, showMenu, draft, recent, rail, railButton, proposal }: Props) {
  const count = draft.changes.length;
  const reviewing = draft.reviewing && count > 0;
  const proposing = proposal.open && proposal.proposals.length > 0;
  // The review's own errors show in the modal: the drawer behind it does not repeat them.
  const problems = reviewing ? draft.problems.filter((message) => !draft.review.messages.includes(message)) : draft.problems;
  const conflicts = reviewing ? draft.conflicts.filter((conflict) => !draft.review.conflicts.includes(conflict)) : draft.conflicts;
  const drawer = draft.draftProblem !== null || problems.length > 0 || conflicts.length > 0 || proposing;
  const band = draft.doc.show.bandLabel;
  return (
    <div className="relative z-30 border-b-2 border-line bg-paper md:sticky md:top-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5 split:h-14 split:flex-nowrap split:max-xl:gap-x-2">
        <nav aria-label="Breadcrumb" className="flex shrink-0 items-center gap-1 text-small">
          <Link href="/admin/shows" className="font-semibold text-gold-darker underline underline-offset-2 hover:text-ink" onClick={draft.keep}>
            Shows
          </Link>
          <span aria-hidden="true">›</span>
        </nav>
        <h1 className="min-w-20 flex-1 truncate text-lead font-semibold text-ink" title={show.title}>
          <span className="sr-only">Edit </span>
          {show.title}
        </h1>
        {/* From 900 to 1279 px the band shows in the left column only, so the top bar stays one line. */}
        {band ? <span className={`${BADGE_CLASS.neutral} max-w-40 shrink-0 truncate split:max-xl:hidden`}>{band}</span> : null}
        <ShowMenu show={show} actions={showMenu} />
        <ShowNeighbours show={show} onLeave={draft.keep} />
        <PublicLink href={show.publicHref} />
        <RailButton open={rail.open} onToggle={rail.onToggle} buttonRef={railButton} />
        <ProposalButton {...proposal} />
        <DraftBar
          count={count}
          choice={draft.choice}
          onChoice={draft.setChoice}
          recent={recent}
          pending={draft.busy}
          reviewing={reviewing}
          onDiscard={draft.discard}
          onSaveOne={draft.saveOne}
          onReview={draft.openReview}
        />
      </div>
      {drawer ? (
        <div className={DRAWER_CLASS}>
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
