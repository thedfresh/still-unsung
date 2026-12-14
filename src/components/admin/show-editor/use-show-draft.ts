"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { saveAdminChangesAction } from "@/app/admin/save-action";
import { useKeptDraft } from "@/components/admin/drafts/use-kept-draft";
import { useServerReview } from "@/components/admin/drafts/use-server-review";
import { useAdminSave } from "@/components/admin/use-admin-save";
import type { ProposalOutcome } from "@/lib/data/changes/pending";
import { choiceOfEvidence, evidenceWords, OWN_KNOWLEDGE, type EvidenceChoice } from "@/lib/evidence-choice";
import { copyProposal, settleConflict } from "@/lib/shows/draft-proposal";
import { same } from "@/lib/same-value";
import { chosenJoinedEdits, movedInShowDraft, rebaseLyricParts, resetKeepingLyricParts, showDraftChanges } from "@/lib/drafts/joined";
import { countedChanges } from "@/lib/order/row-changes";
import { describeStaleness, draftOfData, staleSince, toggleChange, type Change, type DraftDoc } from "@/lib/shows/draft";
import { openKeptShowDraft, type KeptShowDraft } from "@/lib/shows/draft-kept";
import { rebaseAfterSave } from "@/lib/shows/draft-rebase";
import type { ShowEditData } from "@/lib/shows/edit-types";
import { recordDraftKey } from "@/lib/validation/drafts";

type Docs = Pick<KeptShowDraft, "base" | "work">;

/** What the server read of a proposal that can be copied (HSA-395). */
export type CopiedOutcome = Extract<ProposalOutcome, { ok: true }>;

const SETTLE_FIRST = "Settle each conflict first: keep yours or take the agent's.";

/** The conflict of the draft's evidence with the agent's (HSA-395). It has no record: the review words both sides. */
export const EVIDENCE_CONFLICT = "evidence";

/** One conflict in the review's words: the draft's change of the record, and the change it makes with the agent's values. */
export interface ConflictView {
  key: string;
  title: string;
  mine: Change | null;
  theirs: Change | null;
  /** Set for the evidence conflict: both sides in words. */
  evidence?: { mine: string; theirs: string };
}

function conflictViews(show: ShowEditData, docs: Docs, changes: Change[], choice: EvidenceChoice): ConflictView[] {
  return (docs.work.conflicts ?? []).map((conflict) => {
    if (conflict.key === EVIDENCE_CONFLICT) {
      const agent = conflict.theirs[0]?.value as EvidenceChoice;
      return { key: conflict.key, title: "Evidence", mine: null, theirs: null, evidence: { mine: evidenceWords(choice), theirs: evidenceWords(agent) } };
    }
    const mine = changes.find((c) => c.key === conflict.key) ?? null;
    const theirs = showDraftChanges(show, { base: docs.base, work: settleConflict(docs.work, conflict.key, "theirs") }).find((c) => c.key === conflict.key) ?? null;
    return { key: conflict.key, title: mine?.title ?? theirs?.title ?? "A record", mine, theirs };
  });
}

/** The draft with the agent's evidence as one more conflict, to keep the draft's own or take the agent's. */
const withEvidenceConflict = (work: DraftDoc, agent: EvidenceChoice): DraftDoc => ({
  ...work,
  conflicts: [...(work.conflicts ?? []), { key: EVIDENCE_CONFLICT, theirs: [{ path: ["choice"], value: agent }] }],
});

/** What a save needs to bring the draft up to date once the page reads the stored show again. */
interface Saved extends Docs {
  changes: Change[];
  keys: Set<string>;
  showAtSave: ShowEditData;
}

interface CopySetters {
  setDocs: (docs: Docs | ((d: Docs) => Docs)) => void;
  setChoice: (choice: EvidenceChoice) => void;
  /** The server holds this body now: the keeper must not send an older one. */
  held: (body: unknown) => void;
  /** Clear the ticks and the problems shown. */
  reset: () => void;
  /** Show the review. The keeper already holds the draft, so nothing is sent first. */
  showReview: () => void;
}

/** A proposal the draft can take: the draft body to keep on the server, and what the editor does once it is kept. */
export type PreparedCopy = { reasons: string[] } | { reasons?: undefined; body: unknown; adopt: () => void };

/**
 * HSA-395: an agent's proposal copied into the draft. `prepareCopy` merges it with the agent's
 * evidence and changes nothing: it returns the draft body, or why the draft cannot take it. The
 * drawer keeps that body on the server together with the proposal's discard; only then does
 * `adopt` put it into the editor. A draft with no change starts again from the show as stored now.
 * With a conflict, the review opens on it; `settle` keeps the draft's values or takes the agent's.
 * Differing evidence is a conflict too.
 */
function useCopiedProposal(show: ShowEditData, docs: Docs, changes: Change[], choice: EvidenceChoice, set: CopySetters) {
  // Each conflict with both sides in the review's words.
  const proposalConflicts = useMemo(() => conflictViews(show, docs, changes, choice), [show, docs, changes, choice]);
  return {
    proposalConflicts,
    settle: (key: string, side: "mine" | "theirs") => {
      set.reset();
      const agent = key === EVIDENCE_CONFLICT ? docs.work.conflicts?.find((c) => c.key === key)?.theirs[0]?.value : undefined;
      if (side === "theirs" && agent) set.setChoice(agent as EvidenceChoice);
      set.setDocs((d) => ({ ...d, work: settleConflict(d.work, key, side) }));
    },
    prepareCopy: (outcome: CopiedOutcome): PreparedCopy => {
      const open = changes.length > 0;
      const start = open ? docs : { base: draftOfData(outcome.before), work: draftOfData(outcome.before) };
      const result = copyProposal(start.base, start.work, outcome.before, outcome.after, outcome.records, outcome.written);
      if (!result.ok) return { reasons: result.reasons };
      // An open draft keeps its own evidence; where it differs from the agent's, the curator settles it.
      const agent = choiceOfEvidence(outcome.evidence);
      const differs = open && !same(choice, agent);
      const work = differs ? withEvidenceConflict(result.work, agent) : result.work;
      const picked = open ? choice : agent;
      const body = { v: 1, base: start.base, work, choice: picked };
      return {
        body,
        adopt: () => {
          set.held(body);
          set.setDocs({ base: start.base, work });
          set.setChoice(picked);
          set.reset();
          if ((work.conflicts ?? []).length > 0) set.showReview();
        },
      };
    },
  };
}

/** The draft as the page opened it: the kept one, or a fresh copy of the stored show. */
function useOpened(show: ShowEditData, kept: unknown) {
  // A kept draft older than a part of the draft opens with that part filled from the stored show.
  const [start] = useState(() => openKeptShowDraft(kept, show));
  const [docs, setDocs] = useState<Docs>(() => start ?? { base: draftOfData(show), work: draftOfData(show) });
  const [choice, setChoice] = useState<EvidenceChoice>(start?.choice ?? OWN_KNOWLEDGE);
  // What changed in the stored show since the kept draft began. The draft stays as it is.
  const [staleNote] = useState(() => {
    const stale = start ? staleSince(start.base, draftOfData(show)) : null;
    return stale ? describeStaleness(stale) : null;
  });
  const [restored, setRestored] = useState(start !== null);
  return { docs, setDocs, choice, setChoice, staleNote, restored, setRestored };
}

/**
 * The state of the show editor's draft: the working copy, its changes, the draft kept on the
 * server, the evidence, the review and the save. Nothing saves except `saveOne` (a draft of one
 * change) and the review's Save, which applies the server's preview of the ticked changes as one
 * changeset.
 */
export function useShowDraft(show: ShowEditData, kept: unknown) {
  const { docs, setDocs, choice, setChoice, staleNote, restored, setRestored } = useOpened(show, kept);
  const [reviewing, setReviewing] = useState(false);
  const [unticked, setUnticked] = useState<ReadonlySet<string>>(new Set());
  const [formError, setFormError] = useState<string | null>(null);
  // True from a good save until the page reads the stored show again.
  const [settling, setSettling] = useState(false);
  const saved = useRef<Saved | null>(null);
  const ref = useMemo(() => ({ kind: "show" as const, key: recordDraftKey(show.id) }), [show.id]);
  const review = useServerReview();
  // A save that changes an address writes nothing: the review opens on its preview.
  const form = useAdminSave(saveAdminChangesAction, (made) => {
    review.adopt(made, ref);
    setReviewing(true);
  });

  // HSA-373: the lyric pages opened from the rows share this draft; their changes come first.
  const changes = useMemo(() => showDraftChanges(show, docs), [show, docs]);
  const counted = useMemo(() => countedChanges(changes, movedInShowDraft(docs)), [changes, docs]);
  const ticked = useMemo(() => new Set(changes.filter((c) => !unticked.has(c.key)).map((c) => c.key)), [changes, unticked]);
  const body = useMemo(() => ({ v: 1, base: docs.base, work: docs.work, choice }), [docs, choice]);
  const keeper = useKeptDraft(ref, body, changes.length === 0, kept);

  const reset = () => (setUnticked(new Set()), setFormError(null), form.clear());
  const copied = useCopiedProposal(show, docs, changes, choice, { setDocs, setChoice, held: keeper.held, reset, showReview: () => setReviewing(true) });
  const { proposalConflicts } = copied;

  // The review shows the server's preview of the ticked changes, made again when they change.
  // Nothing saves while a conflict waits to be settled.
  const asked = reviewing ? (proposalConflicts.length > 0 ? { error: SETTLE_FIRST } : chosenJoinedEdits(changes, ticked, choice)) : null;
  const askError = asked && "error" in asked ? (asked.error ?? null) : null;
  const askedKey = asked && !askError ? JSON.stringify(asked) : null;
  useEffect(() => {
    // With nothing to send (no tick, a row with an error), no preview is shown, so Save cannot send an old one.
    if (askedKey) review.open({ ...(JSON.parse(askedKey) as { edits: unknown; evidence: unknown }), draft: ref });
    else review.close();
    // `review` changes on each render; the ask is the key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [askedKey, ref]);

  // The page read the stored show again after an undo from the History tab (HSA-357). Undo waits
  // for a draft with no change, so the draft starts again from the stored show.
  const undone = useRef<ShowEditData | null>(null);
  useEffect(() => {
    if (!undone.current || show === undone.current) return;
    undone.current = null;
    const stored = draftOfData(show);
    setDocs({ base: stored, work: stored });
    setSettling(false);
  }, [show, setDocs]);

  // The page read the stored show again after a save: bring the draft up to date.
  useEffect(() => {
    const done = saved.current;
    if (!done || show === done.showAtSave) return;
    saved.current = null;
    // A lyric part whose changes saved goes; one that did not stays in the draft (HSA-373).
    const next = rebaseLyricParts(rebaseAfterSave(done.base, done.work, done.changes, done.keys, show), done.work, done.changes, done.keys);
    setDocs(next ?? resetKeepingLyricParts(draftOfData(show), done.work, done.changes, done.keys));
    setUnticked(new Set());
    setReviewing(false);
    setSettling(false);
  }, [show, setDocs]);

  // The draft body that stays on the server when only some changes are ticked: the unticked
  // changes are kept at once, before the page reads the stored show and rebases the draft.
  const remainderOf = () => (changes.every((c) => ticked.has(c.key)) ? undefined : body);

  const afterSave = (keys: ReadonlySet<string>) => {
    const snapshot: Saved = { ...docs, changes, keys: new Set(keys), showAtSave: show };
    return () => {
      saved.current = snapshot;
      if (remainderOf() !== undefined) keeper.held(body);
      setSettling(true);
    };
  };

  return {
    doc: docs.work,
    /** The show as the draft read it: a closed group compares its part of `doc` with it (HSA-517). */
    base: docs.base,
    update: (change: (doc: DraftDoc) => DraftDoc) => {
      setFormError(null);
      setDocs((d) => ({ ...d, work: change(d.work) }));
    },
    changes,
    /** The changes as the user made them (HSA-528): a move of one row counts one, whatever the save renumbers; that row says "moved". */
    count: counted.count,
    onlyMoved: counted.onlyMoved,
    /** Keep the draft on the server now, before the editor leaves the page. */
    keep: keeper.flush,
    marks: counted.marks,
    ticked,
    toggle: (key: string, on: boolean) => {
      const next = toggleChange(changes, ticked, key, on);
      setUnticked(new Set(changes.filter((c) => !next.has(c.key)).map((c) => c.key)));
    },
    choice,
    setChoice,
    restored,
    staleNote,
    reviewing,
    review,
    openReview: () => {
      form.clear();
      setFormError(null);
      keeper.flush();
      setReviewing(true);
    },
    closeReview: () => {
      review.close();
      setReviewing(false);
    },
    busy: form.pending || review.pending || settling,
    problems: [...(formError ? [formError] : []), ...(askError ? [askError] : []), ...form.messages, ...review.messages],
    conflicts: [...form.conflicts, ...review.conflicts],
    fail: setFormError,
    /** Save a draft of one change straight from the bar. */
    saveOne: () => {
      if (proposalConflicts.length > 0) return setFormError(SETTLE_FIRST);
      const sent = chosenJoinedEdits(changes, ticked, choice);
      if ("error" in sent) return setFormError(sent.error ?? null);
      setFormError(null);
      keeper.flush();
      form.save({ ...sent, draft: ref, remainder: remainderOf() }, afterSave(ticked));
    },
    /**
     * An undo, or an agent's proposal the admin applied (HSA-232), saved a change: wait for the
     * page to read the stored show again, then start the draft from it. Both wait for a draft with no change.
     */
    afterUndo: () => {
      undone.current = show;
      setSettling(true);
    },
    ...copied,
    /** Apply the preview the review shows. */
    saveReviewed: () => review.apply(afterSave(ticked), remainderOf()),
    /** One plain message while the server could not keep the draft; null otherwise. */
    draftProblem: keeper.problem,
    discard: () => {
      const stored = draftOfData(show);
      setDocs({ base: stored, work: stored });
      setUnticked(new Set());
      setReviewing(false);
      setRestored(false);
      setFormError(null);
      form.clear();
      review.close();
      keeper.discard();
    },
  };
}
