"use client";

import { CARRY_STANDALONE, DISCARD_STANDALONE, discardDraftWording, draftLabelWording, standaloneNoticeWording } from "@/lib/data/wording/joined";
import { useEffect, useMemo, useRef, useState } from "react";
import { KeptDraftLink } from "@/components/admin/drafts/kept-draft-link";
import { ServerReviewPanel } from "@/components/admin/drafts/server-review-panel";
import { EvidencePicker } from "@/components/admin/evidence-picker";
import { SaveProblems } from "@/components/admin/save-problems";
import { Message, TextLink } from "@/components/admin/ui/components";
import { BUTTON_CLASS, HINT_CLASS } from "@/components/admin/ui/styles";
import type { Change, ChangeKind } from "@/lib/changes/draft-change";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import { DISPLAY_CHANGE_KEY, ROWS_KEEP_THEIR_VERSION } from "@/lib/lyrics/draft-changes";
import type { LyricsDoc, LyricsEditData } from "@/lib/lyrics/draft";
import { declareVariant, variantVersionChoices } from "@/lib/lyrics/draft-variants";
import { LyricsRail } from "./lyrics-rail";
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
          {change.key === DISPLAY_CHANGE_KEY || change.key.endsWith(`:${DISPLAY_CHANGE_KEY}`) ? <span className="text-small">{ROWS_KEEP_THEIR_VERSION}</span> : null}
          {change.error ? <span className="text-small font-semibold text-danger">{change.error}</span> : null}
        </li>
      ))}
    </ul>
  );
}

/** Where the page is: the way back to the work, or, opened from a show row, the way back to that row (HSA-373). */
function Whereabouts({ data, draft }: { data: LyricsEditData; draft: LyricsDraft }) {
  if (draft.joined) {
    return (
      <nav aria-label="Back to the show" className="text-small">
        {/* The show's draft is kept first, so the show editor opens it with this page's changes. */}
        <KeptDraftLink href={draft.joined.back.href} keep={draft.keep} disabled={draft.busy} className="font-semibold underline">
          <span aria-hidden="true">← </span>
          {draft.joined.back.text}
        </KeptDraftLink>
      </nav>
    );
  }
  return (
    // The header line is the breadcrumb; this is only the way back to the work.
    <nav aria-label="Back to the work" className="text-small">
      <TextLink href={`/admin/works/${data.workId}`}>
        <span aria-hidden="true">← </span>
        {data.title}
      </TextLink>
    </nav>
  );
}

/** The bar at the top: where the page is, the draft's state, Discard and Review and save. */
function TopBar({ data, draft, onReview }: { data: LyricsEditData; draft: LyricsDraft; onReview: () => void }) {
  // Opened from a show, the draft is the show's: the count and the save take the show's changes too.
  const count = draft.reviewChanges.length;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line pb-2">
      <Whereabouts data={data} draft={draft} />
      <span role="status" className={`ml-auto text-small ${count > 0 ? "font-semibold" : "text-muted"}`}>
        {count > 0 ? `${draftLabelWording(!!draft.joined)} · ${changesWords(count)} not saved` : "No unsaved changes"}
      </span>
      {draft.changes.length > 0 ? (
        <button type="button" disabled={draft.busy} className={BUTTON_CLASS.secondary} onClick={draft.discard}>
          {discardDraftWording(!!draft.joined)}
        </button>
      ) : null}
      <button type="button" disabled={draft.busy} className={BUTTON_CLASS.primary} onClick={onReview}>
        Review and save ({count})
      </button>
    </div>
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
 * A work's lyric page (HSA-369). Three columns at 1280 px and wider: the work and its versions on
 * the left, the opened version in the centre, and the rail ("Where it varied", History) on the
 * right; narrower screens stack them. One draft, kept on the server; nothing saves on its own.
 * Review and save shows the server's preview, and Save applies it as one change.
 */
export function LyricsEditor({ data, recent, kept, declare = null, joined = null }: { data: LyricsEditData; recent: RecentEvidence[]; kept: unknown; declare?: DeclareAsk | null; joined?: JoinedOpen | null }) {
  return joined ? <JoinedLyricsEditor data={data} recent={recent} declare={declare} joined={joined} /> : <OwnLyricsEditor data={data} recent={recent} kept={kept} declare={declare} />;
}

/** The page on its own: its draft is kind `lyrics`, keyed by the work. */
function OwnLyricsEditor({ data, recent, kept, declare }: { data: LyricsEditData; recent: RecentEvidence[]; kept: unknown; declare: DeclareAsk | null }) {
  return <LyricsPage data={data} recent={recent} declare={declare} draft={useLyricsDraft(data, kept)} />;
}

/** The page opened from a show row (HSA-373): its draft is part of the show's draft. */
function JoinedLyricsEditor({ data, recent, declare, joined }: { data: LyricsEditData; recent: RecentEvidence[]; declare: DeclareAsk | null; joined: JoinedOpen }) {
  return <LyricsPage data={data} recent={recent} declare={declare} draft={useJoinedLyricsDraft(data, joined)} />;
}

function LyricsPage({ data, recent, declare, draft }: { data: LyricsEditData; recent: RecentEvidence[]; declare: DeclareAsk | null; draft: LyricsDraft }) {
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

  return (
    // The wide admin frame does not scroll the window from 900 px: the page scrolls in its own box.
    <div className="flex flex-col gap-3 split:min-h-0 split:flex-1 split:overflow-y-auto split:px-1">
      <h1 className="text-xl font-semibold">Lyrics of {data.title}</h1>
      <TopBar
        data={data}
        draft={draft}
        onReview={() => {
          setReviewing(true);
          draft.openReview();
        }}
      />
      {draft.keepProblem ? <Message tone="error">{draft.keepProblem}</Message> : null}
      <StandaloneDraft draft={draft} />
      {draft.restored ? (
        <Message tone="info">
          <p>A draft from an earlier visit is open. Nothing is saved until you save it.</p>
          {draft.stale ? <p>The stored versions are newer than the draft. A save will show both versions of a changed record.</p> : null}
        </Message>
      ) : null}
      {reviewing ? <ReviewDrawer draft={draft} recent={recent} onBack={back} /> : null}
      <fieldset disabled={locked} className="m-0 grid min-w-0 gap-6 border-0 p-0 xl:grid-cols-[18rem_minmax(0,1fr)_18rem]">
        <div className="min-w-0" data-column="versions">
          {/* While a promotion is open, the versions and the passages wait: a change here would move under it. */}
          <fieldset disabled={promotion.panel !== null} className="m-0 flex min-w-0 flex-col gap-5 border-0 p-0">
            <VersionList data={data} doc={draft.doc} update={draft.update} marks={marks} openKey={promotion.listed === null ? openKey : null} onOpen={setOpenKey} promoted={promotion.listed} />
            <PassageList data={data} draft={draft} marks={marks} locked={locked} onOpenVersion={setOpenKey} />
          </fieldset>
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
        <div className="min-w-0" data-column="rail">
          <LyricsRail
            data={data}
            doc={draft.doc}
            version={opened}
            onOpenVariant={setOpenVariant}
            leave={draft.keep}
            unsaved={draft.reviewChanges.length > 0}
            convert={{ evidence: draft.evidence, setEvidence: draft.setEvidence, recent }}
          />
        </div>
      </fieldset>
    </div>
  );
}
