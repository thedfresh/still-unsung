"use client";

import { CARRY_STANDALONE, DISCARD_STANDALONE, discardDraftWording, standaloneNoticeWording } from "@/lib/data/wording/joined";
import { useEffect, useMemo, useRef, useState } from "react";
import { ServerReviewPanel } from "@/components/admin/drafts/server-review-panel";
import { EvidencePicker } from "@/components/admin/evidence-picker";
import { SAVE_BAR_ROOM, SaveBar } from "@/components/admin/save-bar";
import { SaveProblems } from "@/components/admin/save-problems";
import { Message } from "@/components/admin/ui/components";
import { BUTTON_CLASS, HINT_CLASS } from "@/components/admin/ui/styles";
import { LabelsAbove } from "@/components/admin/ui/compact";
import type { Change, ChangeKind } from "@/lib/changes/draft-change";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { IndexSteps } from "@/lib/data/index-steps";
import { DISPLAY_CHANGE_KEY, ROWS_KEEP_THEIR_VERSION, SHOWN_BY_DEFAULT } from "@/lib/lyrics/draft-changes";
import type { LyricsDoc, LyricsEditData } from "@/lib/lyrics/draft";
import { declareVariant, variantVersionChoices } from "@/lib/lyrics/draft-variants";
import { GroomedSwitch } from "./groomed-switch";
import { LyricsHeader } from "./lyrics-header";
import { LyricsHistory, WhereItVariedGroup } from "./where-it-varied";
import { usePromotion } from "./promote-flow";
import { PassageList } from "./passage-list";
import { useJoinedLyricsDraft, type JoinedOpen } from "./use-joined-lyrics-draft";
import { useLyricsDraft, type LyricsDraft } from "./use-lyrics-draft";
import { VersionBand } from "./version-band";
import { VersionList } from "./version-list";

/** What `?declare=1` asks (HSA-371, used by the show row): declare a variant, on `version=<id>` when given. */
export interface DeclareAsk {
  versionId: number | null;
}

/** The words version a declare opens on: the one asked for, else the standard, else the first words version; and the new variant's key. */
function declareTarget(doc: LyricsDoc, ask: DeclareAsk): { versionKey: string; variantKey: string } | null {
  const choices = variantVersionChoices(doc);
  const target = choices.find((v) => v.id !== null && v.id === ask.versionId) ?? choices.find((v) => v.key === doc.displayKey) ?? choices[0];
  return target ? { versionKey: target.key, variantKey: declareVariant(doc, target.key).key } : null;
}

/** Declare the variant once, then take `declare` off the address, so a reload does not declare another. */
function useDeclareOnce(declaring: { versionKey: string } | null, draft: LyricsDraft) {
  const done = useRef(false);
  useEffect(() => {
    if (!declaring || done.current) return;
    done.current = true;
    draft.update((d) => declareVariant(d, declaring.versionKey).doc);
    const url = new URL(window.location.href);
    url.searchParams.delete("declare");
    url.searchParams.delete("version");
    // State null, not `history.state`: given its own state, Next.js does not take the new address,
    // so its router keeps `declare`, and a later server action puts it back and declares again.
    window.history.replaceState(null, "", url);
    // Once, on the first render: the draft's later changes are the curator's.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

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
 * The draft's count, evidence, Discard and Review and save, in the one save bar at the foot of the
 * window (HSA-516). Opened from a show, the draft is the show's: the count and the save take the
 * show's changes too, and Discard drops only this page's.
 */
function LyricsSaveBar({ draft, recent, reviewing, onReview }: { draft: LyricsDraft; recent: RecentEvidence[]; reviewing: boolean; onReview: () => void }) {
  return (
    <SaveBar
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

/** Opened from a show: a draft of the page on its own is never lost silently. Carry it into the show's draft, or discard it (HSA-373). */
function StandaloneDraft({ draft }: { draft: LyricsDraft }) {
  const found = draft.joined?.standalone;
  if (!draft.joined || (!found && !draft.joined.standaloneProblem)) return null;
  return (
    <Message tone={draft.joined.standaloneProblem ? "error" : "info"}>
      {found ? (
        <>
          <p>
            {standaloneNoticeWording(changesWords(found.count), draft.changes.length > 0)}
          </p>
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
 * no preview (it failed), the evidence, the errors and the way to try again show under the top bar.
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

/**
 * A work's lyric page (HSA-369). Two columns at 1024 px and wider: on the left the groups that
 * start as summaries (HSA-517): the versions, the passages and "Where it varied"; the opened
 * version on the right. History opens from the ⋯ menu, in the modal. One draft, kept on the server; nothing saves on its own.
 * Review and save shows the server's preview, and Save applies it as one change.
 */
export function LyricsEditor({ joined = null, ...props }: PageProps & { kept: unknown; joined?: JoinedOpen | null }) {
  return joined ? <JoinedLyricsEditor {...props} joined={joined} /> : <OwnLyricsEditor {...props} />;
}

/** What the page gives the editor besides the draft: the stored work, the recent evidence, the declare ask and the previous and next songs (HSA-516). */
interface PageProps {
  data: LyricsEditData;
  recent: RecentEvidence[];
  declare?: DeclareAsk | null;
  steps?: IndexSteps;
}

/** The page on its own: its draft is kind `lyrics`, keyed by the work. */
function OwnLyricsEditor({ kept, ...props }: PageProps & { kept: unknown }) {
  return <LyricsPage {...props} draft={useLyricsDraft(props.data, kept)} />;
}

/** The page opened from a show row (HSA-373): its draft is part of the show's draft. */
function JoinedLyricsEditor({ joined, ...props }: PageProps & { kept: unknown; joined: JoinedOpen }) {
  return <LyricsPage {...props} draft={useJoinedLyricsDraft(props.data, joined)} />;
}

const NO_STEPS: IndexSteps = { previous: null, next: null };

function LyricsPage({ data, recent, declare = null, steps = NO_STEPS, draft }: PageProps & { draft: LyricsDraft }) {
  // `?declare=1` (HSA-371): the version it declares on, and the key the new variant gets, are known before the first render.
  const [declaring] = useState(() => (declare ? declareTarget(draft.doc, declare) : null));
  const [openKey, setOpenKey] = useState<string | null>(() => declaring?.versionKey ?? draft.doc.displayKey ?? draft.doc.versions[0]?.key ?? null);
  const [openVariant, setOpenVariant] = useState<string | null>(() => declaring?.variantKey ?? null);
  useDeclareOnce(declaring, draft);
  const [reviewing, setReviewing] = useState(false);
  const marks = useMemo(() => new Map<string, ChangeKind>(draft.changes.map((change) => [change.key, change.kind])), [draft.changes]);
  const opened = draft.doc.versions.find((version) => version.key === openKey) ?? null;
  const locked = draft.review.readout !== null || draft.busy;
  // HSA-376: tick the opened version's variants, then make a version from them; it saves on its own.
  const promotion = usePromotion({ data, draft, versionKey: opened?.key ?? null, versionId: opened?.id ?? null, recent, locked });
  const back = () => {
    draft.closeReview();
    setReviewing(false);
  };
  const [history, setHistory] = useState(false);

  return (
    // The wide admin frame does not scroll the window from 900 px: the page scrolls in its own box, once. Its foot keeps room for the save bar.
    <div className={`flex flex-col gap-3 split:min-h-0 split:flex-1 split:overflow-y-auto split:px-1 ${SAVE_BAR_ROOM}`}>
      <LyricsHeader data={data} draft={draft} steps={steps} onHistory={() => setHistory(true)} />
      {history ? <LyricsHistory data={data} leave={draft.keep} unsaved={draft.reviewChanges.length > 0} onClose={() => setHistory(false)} /> : null}
      {draft.keepProblem ? <Message tone="error">{draft.keepProblem}</Message> : null}
      <StandaloneDraft draft={draft} />
      {draft.restored ? (
        <Message tone="info">
          <p>A draft from an earlier visit is open. Nothing is saved until you save it.</p>
          {draft.stale ? <p>The stored versions are newer than the draft. A save will show both versions of a changed record.</p> : null}
        </Message>
      ) : null}
      {reviewing ? <ReviewDrawer draft={draft} recent={recent} onBack={back} /> : null}
      <fieldset disabled={locked} className="m-0 grid min-w-0 gap-6 border-0 p-0 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-5" data-column="versions">
          {/* The lists are open cards, each label above its field (HSA-527). */}
          <LabelsAbove value>
            <GroomedSwitch doc={draft.doc} base={draft.base} update={draft.update} />
            {/* While a promotion is open, the versions and the passages wait: a change here would move under it. */}
            <fieldset disabled={promotion.panel !== null} className="m-0 flex min-w-0 flex-col gap-5 border-0 p-0">
              <VersionList data={data} doc={draft.doc} update={draft.update} marks={marks} openKey={promotion.listed === null ? openKey : null} onOpen={setOpenKey} promoted={promotion.listed} />
              <PassageList data={data} draft={draft} marks={marks} locked={locked} onOpenVersion={setOpenKey} />
            </fieldset>
            {/* The variants and the renditions: a card of the left column, not a side column (HSA-517). */}
            <WhereItVariedGroup
              data={data}
              doc={draft.doc}
              version={opened}
              onOpenVariant={setOpenVariant}
              unsaved={draft.reviewChanges.length > 0}
              convert={{ evidence: draft.evidence, setEvidence: draft.setEvidence, recent }}
            />
          </LabelsAbove>
        </div>
        <div className="min-w-0" data-column="version">
          {/* Keyed by the version: its menu and cite form close when another version opens. */}
          {promotion.panel ? (
            promotion.panel
          ) : opened ? (
            <VersionBand key={opened.key} data={data} draft={draft} version={opened} recent={recent} marks={marks} locked={locked} variantOpen={{ key: openVariant, set: setOpenVariant }} promote={promotion.ticking} />
          ) : (
            <p className={HINT_CLASS}>Open a version on the left, or add one.</p>
          )}
        </div>
      </fieldset>
      <LyricsSaveBar
        draft={draft}
        recent={recent}
        reviewing={reviewing}
        onReview={() => {
          setReviewing(true);
          draft.openReview();
        }}
      />
    </div>
  );
}
