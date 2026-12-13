"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { applyProposalAction, discardProposalAction, keepCopiedProposalAction, readProposalForCopyAction } from "@/app/admin/(frame)/changes/pending/actions";
import { PreviewWarnings } from "@/components/admin/preview-warnings";
import { ReadoutView } from "@/components/admin/readout-view";
import { SaveProblems } from "@/components/admin/save-problems";
import { BOX_TOP_CLASS, CloseButton } from "@/components/admin/ui/close-button";
import { Message } from "@/components/admin/ui/components";
import { BUTTON_CLASS } from "@/components/admin/ui/styles";
import { useAdminSave } from "@/components/admin/use-admin-save";
import type { ShowProposal } from "@/lib/data/changes/pending";
import type { CopiedOutcome, PreparedCopy } from "./use-show-draft";

export const PROPOSAL_DRAWER_ID = "proposal-drawer";

/** Why Apply waits while the draft has unsaved changes (decision 3: an unsaved draft is never touched). */
export const DRAFT_OPEN_REASON = "Save or discard your draft first, or copy the proposal into it.";
/** Why Copy waits while an earlier copy left conflicts (HSA-395). */
const CONFLICTS_OPEN_REASON = "Settle the conflicts in your draft first.";
const NEW_PREVIEW = "Nothing was saved. The agent must make a new preview.";

const utc = (date: Date) => `${new Date(date).toISOString().slice(0, 16).replace("T", " ")} UTC`;

/** The notice's words: "An agent proposes 3 changes", or the number of proposals when there are several. */
export function proposalNotice(proposals: ShowProposal[]): string {
  if (proposals.length > 1) return `${proposals.length} agent proposals`;
  // The drawer's cards, one per change: the same number the drawer lists. With no readout, the records it writes.
  const first = proposals[0];
  const n = first?.readout ? first.readout.groups.reduce((sum, group) => sum + group.cards.length, 0) : (first?.records.length ?? 0);
  return n === 0 ? "An agent proposes changes" : `An agent proposes ${n} ${n === 1 ? "change" : "changes"}`;
}

interface Props {
  /** The show the editor holds: the server refuses a proposal that does not name it. */
  showId: number;
  proposals: ShowProposal[];
  /** The proposal shown, and its marks in the editor. */
  index: number;
  onIndex: (index: number) => void;
  /** True while the draft has unsaved changes: Apply waits. */
  unsaved: boolean;
  /** A good apply: the editor starts its draft again from the show the page reads next. */
  onApplied: () => void;
  /** HSA-395: merge the proposal into the draft. Changes nothing until the server keeps the result. */
  onCopy: (outcome: CopiedOutcome) => PreparedCopy;
  /** True while the draft has conflicts to settle from an earlier copy: Copy waits. */
  conflicts: boolean;
  onClose: () => void;
}

/**
 * HSA-395: "Copy into my draft". The server reads the show before and after the proposal; the
 * editor merges the proposal's changes into its draft with the agent's evidence; then one server
 * action keeps that draft and discards the proposal in one transaction. Only after it succeeds
 * does the editor adopt the draft. If it fails, nothing is discarded and the drawer says why. A
 * proposal the draft cannot take stays, with the reasons.
 */
function useCopy(showId: number, onCopy: Props["onCopy"], done: () => void) {
  const router = useRouter();
  const [copying, start] = useTransition();
  const [refusal, setRefusal] = useState<{ id: number; reasons: string[] } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const copy = (changesetId: number) => {
    setRefusal(null);
    setProblem(null);
    start(async () => {
      const read = await readProposalForCopyAction({ changesetId, showId });
      if (!read.ok) return setProblem(read.error.message);
      const prepared = read.data.ok ? onCopy(read.data) : { reasons: read.data.reasons };
      if (prepared.reasons) return setRefusal({ id: changesetId, reasons: prepared.reasons });
      const kept = await keepCopiedProposalAction({ changesetId, showId, body: prepared.body });
      if (!kept.ok) return setProblem(`Nothing was copied and the proposal is still open: ${kept.error.message}`);
      prepared.adopt();
      done();
      router.refresh();
    });
  };
  const clear = () => (setRefusal(null), setProblem(null));
  return { copying, refusal, problem, copy, clear };
}

/**
 * HSA-232: an agent's open proposal on this show, under the show's header where the review opens. It
 * lists the proposal's changes by record, as the preview's own page does, with the agent's
 * evidence; the editor marks the same records in place. Apply and Discard take the whole
 * proposal. Apply waits while the draft has unsaved changes.
 */
export function ProposalDrawer({ showId, proposals, index, onIndex, unsaved, onApplied, onCopy, conflicts, onClose }: Props) {
  const router = useRouter();
  const applier = useAdminSave(applyProposalAction);
  const [discarding, startDiscard] = useTransition();
  const [problem, setProblem] = useState<string | null>(null);
  const copier = useCopy(showId, onCopy, () => (onIndex(0), onClose()));
  // The proposal the last apply tried: a refusal belongs to it, not to the next one.
  const [tried, setTried] = useState<number | null>(null);
  const proposal = proposals[Math.min(index, proposals.length - 1)];
  const refused = tried === proposal?.id && (applier.messages.length > 0 || applier.conflicts.length > 0);
  // A refused apply spends the preview's token: read the proposals again, so the dead one leaves.
  useEffect(() => {
    if (refused) router.refresh();
  }, [refused, router]);
  if (!proposal) return null;
  const busy = applier.pending || discarding || copier.copying;
  // A refusal on one proposal must not keep Apply disabled on the next.
  const next = () => {
    applier.clear();
    copier.clear();
    setProblem(null);
    onIndex((index + 1) % proposals.length);
  };
  const copyRefused = copier.refusal?.id === proposal.id ? copier.refusal.reasons : null;
  const discard = () => {
    applier.clear();
    copier.clear();
    setProblem(null);
    startDiscard(async () => {
      const result = await discardProposalAction({ changesetId: proposal.id, showId });
      if (!result.ok) return setProblem(result.error.message);
      onIndex(0);
      router.refresh();
    });
  };
  return (
    <section id={PROPOSAL_DRAWER_ID} aria-labelledby="proposal-title" className={`${BOX_TOP_CLASS} flex max-h-[60vh] flex-col gap-3 overflow-y-auto rounded-card border-2 border-proposed bg-paper px-3 pb-3`}>
      <CloseButton title="The agent's proposal" onClose={onClose} disabled={busy} />
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="proposal-title" className="text-lg font-semibold">
          The agent&apos;s proposal{proposals.length > 1 ? ` (${index + 1} of ${proposals.length})` : ""}
        </h2>
        {proposals.length > 1 ? (
          <button type="button" disabled={busy} className={BUTTON_CLASS.secondary} onClick={() => next()}>
            Next proposal
          </button>
        ) : null}
      </div>
      <p>
        By {proposal.userEmail ?? "an agent"}. Evidence: {proposal.evidence}. Made {utc(proposal.createdAt)}
        {proposal.expiresAt ? `; it expires at ${utc(proposal.expiresAt)}` : ""}.
      </p>
      <p>
        The editor marks what it adds, changes or removes in this colour, with the word &ldquo;Proposed&rdquo; for a screen reader. Nothing is saved until you apply it. Copy puts it into your draft
        with the agent&apos;s evidence, so you can trim it and save it as your own.
      </p>
      <PreviewWarnings warnings={proposal.warnings} noun="proposal" />
      {proposal.readout ? (
        // Folded, the drawer is short, and the marked rows under it show.
        <details open>
          <summary className="cursor-pointer font-semibold">The changes, by record</summary>
          <ReadoutView readout={proposal.readout} />
        </details>
      ) : (
        <p>{proposal.counts}</p>
      )}
      {problem ?? copier.problem ? <Message tone="error">{problem ?? copier.problem}</Message> : null}
      {copyRefused ? (
        <Message tone="error">
          <p>Your draft cannot take this proposal. Apply it whole or discard it.</p>
          <ul className="list-disc pl-5">
            {copyRefused.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </Message>
      ) : null}
      <SaveProblems messages={refused ? [...applier.messages, NEW_PREVIEW] : []} conflicts={applier.conflicts} />
      {unsaved ? <p className="font-semibold">{DRAFT_OPEN_REASON}</p> : null}
      {conflicts ? <p className="font-semibold">{CONFLICTS_OPEN_REASON}</p> : null}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy || unsaved || refused || !proposal.readout}
          className={BUTTON_CLASS.save}
          onClick={() => {
            setTried(proposal.id);
            applier.save({ changesetId: proposal.id, showId }, () => (onIndex(0), onApplied()));
          }}
        >
          {applier.pending ? "Applying…" : "Apply this proposal"}
        </button>
        <button type="button" disabled={busy || refused || conflicts || copyRefused !== null || !proposal.readout} className={BUTTON_CLASS.proposed} onClick={() => copier.copy(proposal.id)}>
          {copier.copying ? "Copying…" : "Copy into my draft"}
        </button>
        <button type="button" disabled={busy} className={BUTTON_CLASS.danger} onClick={discard}>
          {discarding ? "Discarding…" : "Discard this proposal"}
        </button>
      </div>
    </section>
  );
}
