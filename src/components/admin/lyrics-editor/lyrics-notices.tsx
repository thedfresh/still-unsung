"use client";

import { CARRY_STANDALONE, DISCARD_STANDALONE, discardDraftWording, standaloneNoticeWording } from "@/lib/data/wording/joined";
import { KeptDraftLink } from "@/components/admin/drafts/kept-draft-link";
import { ServerReviewPanel } from "@/components/admin/drafts/server-review-panel";
import { EvidencePicker } from "@/components/admin/evidence-picker";
import { SaveBar } from "@/components/admin/save-bar";
import { SaveProblems } from "@/components/admin/save-problems";
import { Message } from "@/components/admin/ui/components";
import { BUTTON_CLASS } from "@/components/admin/ui/styles";
import type { Change } from "@/lib/changes/draft-change";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import { DISPLAY_CHANGE_KEY, ROWS_KEEP_THEIR_VERSION, SHOWN_BY_DEFAULT } from "@/lib/lyrics/draft-changes";
import type { LyricsDraft } from "./use-lyrics-draft";

/**
 * The lyric page's notices, review and save bar (HSA-369, HSA-540): what the panel shows over its
 * cards, and the bar at its foot.
 */

const changesWords = (count: number) => `${count} ${count === 1 ? "change" : "changes"}`;

/** The changes of the draft, as the review lists them above the server's preview. */
function ChangeList({ changes }: { changes: Change[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {changes.map((change) => (
        <li key={change.key} className="flex flex-col">
          <span className="font-semibold">{change.title}</span>
          {change.lines.map((line) => (
            <span key={line.field} className="text-small">
              {line.field}: {line.before ?? "none"} → {line.after ?? "none"}
            </span>
          ))}
          {(change.key === DISPLAY_CHANGE_KEY || change.key.endsWith(`:${DISPLAY_CHANGE_KEY}`)) && change.lines.some((line) => line.field === SHOWN_BY_DEFAULT) ? <span className="text-small">{ROWS_KEEP_THEIR_VERSION}</span> : null}
          {change.error ? <span className="text-small font-semibold text-danger">{change.error}</span> : null}
        </li>
      ))}
    </ul>
  );
}

/**
 * The draft's count, evidence, Discard and Review and save, in the save bar at the panel's foot
 * (HSA-540). Opened from a show, the draft is the show's: the count and the save take the show's
 * changes too, and Discard drops only this page's.
 */
export function LyricsSaveBar({ draft, recent, reviewing, onReview }: { draft: LyricsDraft; recent: RecentEvidence[]; reviewing: boolean; onReview: () => void }) {
  return (
    <SaveBar
      place="panel"
      count={draft.count}
      unsaved={draft.changes.length > 0}
      choice={draft.evidence}
      onChoice={draft.setEvidence}
      recent={recent}
      pending={draft.busy}
      reviewing={reviewing}
      onDiscard={draft.discard}
      onReview={onReview}
      discardLabel={draft.joined ? discardDraftWording(true) : undefined}
      // Opened from a show, Discard drops only this page's changes: with none, it is off (HSA-517).
      discardable={draft.changes.length > 0}
    />
  );
}

/** Opened from a show row (HSA-373): the way back to that row, in place of "Back to Songs". The show's draft is kept first. */
export function BackToShow({ draft }: { draft: LyricsDraft }) {
  if (!draft.joined) return null;
  return (
    <KeptDraftLink href={draft.joined.back.href} keep={draft.keep} disabled={draft.busy} className="inline-flex min-h-9 items-center font-semibold underline underline-offset-4">
      <span aria-hidden="true">← </span>
      {draft.joined.back.text}
    </KeptDraftLink>
  );
}

/** Opened from a show: a draft of the page on its own is never lost silently. Carry it into the show's draft, or discard it (HSA-373). */
function StandaloneDraft({ draft }: { draft: LyricsDraft }) {
  const found = draft.joined?.standalone;
  if (!draft.joined || (!found && !draft.joined.standaloneProblem)) return null;
  return (
    <Message tone={draft.joined.standaloneProblem ? "error" : "info"}>
      {found ? (
        <>
          <p>{standaloneNoticeWording(changesWords(found.count), draft.changes.length > 0)}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" disabled={draft.busy} className={BUTTON_CLASS.secondary} onClick={found.carry}>
              {CARRY_STANDALONE}
            </button>
            <button type="button" disabled={draft.busy} className={BUTTON_CLASS.secondary} onClick={found.discard}>
              {DISCARD_STANDALONE}
            </button>
          </div>
        </>
      ) : null}
      {draft.joined.standaloneProblem ? <p>{draft.joined.standaloneProblem}</p> : null}
    </Message>
  );
}

/** The problems of the draft: the page's own, above the review. */
function DraftProblems({ problems }: { problems: string[] }) {
  if (problems.length === 0) return null;
  return (
    <Message tone="error">
      {problems.map((problem) => (
        <p key={problem}>{problem}</p>
      ))}
    </Message>
  );
}

/**
 * The review: a modal with the evidence, the problems, the draft's changes and the server's
 * preview. The evidence is in the modal, so a new choice asks for the preview again. When there is
 * no preview (it failed), the evidence, the errors and the way to try again show at the panel's top.
 */
function ReviewDrawer({ draft, recent, onBack }: { draft: LyricsDraft; recent: RecentEvidence[]; onBack: () => void }) {
  const { review } = draft;
  // Stays open while the evidence is incomplete: the problem shows here, Save waits, and the preview is made again once it is complete.
  if (review.readout || review.pending || draft.evidenceHeld) {
    return (
      <ServerReviewPanel review={review} saveLabel={`Save ${changesWords(draft.reviewChanges.length)}`} onSave={draft.save} onBack={onBack}>
        {/* A preview made again for each choice; not while Save applies the one shown. */}
        <fieldset disabled={review.saving} className="m-0 min-w-0 border-0 p-0">
          <EvidencePicker value={draft.evidence} onChange={draft.setEvidence} recent={recent} />
        </fieldset>
        <DraftProblems problems={draft.problems} />
        <h3 className="font-semibold">{draft.joined ? "Your changes: the show's and this work's" : "Your changes"}</h3>
        <ChangeList changes={draft.reviewChanges} />
      </ServerReviewPanel>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <EvidencePicker value={draft.evidence} onChange={draft.setEvidence} recent={recent} />
      <DraftProblems problems={draft.problems} />
      <SaveProblems messages={review.messages} conflicts={review.conflicts} />
      <div className="flex flex-wrap gap-2">
        <button type="button" className={BUTTON_CLASS.secondary} onClick={draft.openReview}>
          Make the preview again
        </button>
        <button type="button" className={BUTTON_CLASS.secondary} onClick={onBack}>
          Back to editing
        </button>
      </div>
    </div>
  );
}

/** What the panel says over its cards: the keep problem, the draft opened alone, the restored draft, and the review. */
export function LyricsNotices({ draft, recent, reviewing, onBack }: { draft: LyricsDraft; recent: RecentEvidence[]; reviewing: boolean; onBack: () => void }) {
  return (
    <>
      {draft.keepProblem ? <Message tone="error">{draft.keepProblem}</Message> : null}
      <StandaloneDraft draft={draft} />
      {draft.restored ? (
        <Message tone="info">
          <p>A draft from an earlier visit is open. Nothing is saved until you save it.</p>
          {draft.stale ? <p>The stored versions are newer than the draft. A save will show both versions of a changed record.</p> : null}
        </Message>
      ) : null}
      {reviewing ? <ReviewDrawer draft={draft} recent={recent} onBack={onBack} /> : null}
    </>
  );
}
