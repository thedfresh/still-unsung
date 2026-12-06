"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
import { PassageList } from "./passage-list";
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
    window.history.replaceState(window.history.state, "", url);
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
          {change.key === DISPLAY_CHANGE_KEY ? <span className="text-small">{ROWS_KEEP_THEIR_VERSION}</span> : null}
          {change.error ? <span className="text-small font-semibold text-danger">{change.error}</span> : null}
        </li>
      ))}
    </ul>
  );
}

/** The bar at the top: where the page is, the draft's state, Discard and Review and save. */
function TopBar({ data, draft, onReview }: { data: LyricsEditData; draft: LyricsDraft; onReview: () => void }) {
  const count = draft.changes.length;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line pb-2">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-small">
        <TextLink href="/admin/works">Works</TextLink>
        <span aria-hidden="true">›</span>
        <TextLink href={`/admin/works/${data.workId}`}>{data.title}</TextLink>
        <span aria-hidden="true">›</span>
        <span className="font-semibold">Lyrics</span>
      </nav>
      <span role="status" className={`ml-auto text-small ${count > 0 ? "font-semibold" : "text-muted"}`}>
        {count > 0 ? `Draft · ${changesWords(count)} not saved` : "No unsaved changes"}
      </span>
      {count > 0 ? (
        <button type="button" disabled={draft.busy} className={BUTTON_CLASS.secondary} onClick={draft.discard}>
          Discard the draft
        </button>
      ) : null}
      <button type="button" disabled={draft.busy} className={BUTTON_CLASS.primary} onClick={onReview}>
        Review and save ({count})
      </button>
    </div>
  );
}

/** The review under the top bar: the evidence, the problems, the draft's changes and the server's preview. */
function ReviewDrawer({ draft, recent, onBack }: { draft: LyricsDraft; recent: RecentEvidence[]; onBack: () => void }) {
  const { review } = draft;
  return (
    <div className="flex flex-col gap-3">
      <EvidencePicker value={draft.evidence} onChange={draft.setEvidence} recent={recent} />
      {draft.problems.length > 0 ? (
        <Message tone="error">
          {draft.problems.map((problem) => (
            <p key={problem}>{problem}</p>
          ))}
        </Message>
      ) : null}
      <SaveProblems messages={review.messages} conflicts={review.conflicts} />
      {review.readout || review.pending ? (
        <ServerReviewPanel review={review} saveLabel={`Save ${changesWords(draft.changes.length)}`} onSave={draft.save} onBack={onBack}>
          <h3 className="font-semibold">Your changes</h3>
          <ChangeList changes={draft.changes} />
        </ServerReviewPanel>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={BUTTON_CLASS.secondary} onClick={draft.openReview}>
            Make the preview again
          </button>
          <button type="button" className={BUTTON_CLASS.secondary} onClick={onBack}>
            Back to editing
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * A work's lyric page (HSA-369). Three columns at 1280 px and wider: the work and its versions on
 * the left, the opened version in the centre, and the rail ("Where it varied", History) on the
 * right; narrower screens stack them. One draft, kept on the server; nothing saves on its own.
 * Review and save shows the server's preview, and Save applies it as one change.
 */
export function LyricsEditor({ data, recent, kept, declare = null }: { data: LyricsEditData; recent: RecentEvidence[]; kept: unknown; declare?: DeclareAsk | null }) {
  const draft = useLyricsDraft(data, kept);
  // `?declare=1` (HSA-371): the version it declares on, and the key the new variant gets, are known before the first render.
  const [declaring] = useState(() => (declare ? declareTarget(draft.doc, declare) : null));
  const [openKey, setOpenKey] = useState<string | null>(() => declaring?.versionKey ?? draft.doc.displayKey ?? draft.doc.versions[0]?.key ?? null);
  const [openVariant, setOpenVariant] = useState<string | null>(() => declaring?.variantKey ?? null);
  useDeclareOnce(declaring, draft);
  const [reviewing, setReviewing] = useState(false);
  const marks = useMemo(() => new Map<string, ChangeKind>(draft.changes.map((change) => [change.key, change.kind])), [draft.changes]);
  const opened = draft.doc.versions.find((version) => version.key === openKey) ?? null;
  const locked = draft.review.readout !== null || draft.busy;
  const back = () => {
    draft.review.close();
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
      {draft.restored ? (
        <Message tone="info">
          <p>A draft from an earlier visit is open. Nothing is saved until you save it.</p>
          {draft.stale ? <p>The stored versions are newer than the draft. A save will show both versions of a changed record.</p> : null}
        </Message>
      ) : null}
      {reviewing ? <ReviewDrawer draft={draft} recent={recent} onBack={back} /> : null}
      <fieldset disabled={locked} className="m-0 grid min-w-0 gap-6 border-0 p-0 xl:grid-cols-[18rem_minmax(0,1fr)_18rem]">
        <div className="min-w-0" data-column="versions">
          <div className="flex flex-col gap-5">
            <VersionList data={data} doc={draft.doc} update={draft.update} marks={marks} openKey={openKey} onOpen={setOpenKey} />
            <PassageList data={data} draft={draft} marks={marks} locked={locked} onOpenVersion={setOpenKey} />
          </div>
        </div>
        <div className="min-w-0" data-column="version">
          {/* Keyed by the version: its menu and cite form close when another version opens. */}
          {opened ? (
            <VersionBand key={opened.key} data={data} draft={draft} version={opened} recent={recent} marks={marks} locked={locked} variantOpen={{ key: openVariant, set: setOpenVariant }} />
          ) : (
            <p className={HINT_CLASS}>Open a version on the left, or add one.</p>
          )}
        </div>
        <div className="min-w-0" data-column="rail">
          <LyricsRail data={data} doc={draft.doc} version={opened} onOpenVariant={setOpenVariant} leave={draft.keep} unsaved={draft.changes.length > 0} />
        </div>
      </fieldset>
    </div>
  );
}
