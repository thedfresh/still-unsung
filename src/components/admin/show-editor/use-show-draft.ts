"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { saveAdminChangesAction } from "@/app/admin/save-action";
import { useKeptDraft } from "@/components/admin/drafts/use-kept-draft";
import { useServerReview } from "@/components/admin/drafts/use-server-review";
import { useAdminSave } from "@/components/admin/use-admin-save";
import { evidenceOf, OWN_KNOWLEDGE, type EvidenceChoice } from "@/lib/evidence-choice";
import { describeStaleness, draftOfData, editsOf, marksOf, staleSince, toggleChange, type Change, type DraftDoc } from "@/lib/shows/draft";
import { buildChanges } from "@/lib/shows/draft-changes";
import { fillSegmentValues, fillSetFields } from "@/lib/shows/draft-details";
import { fillLineup } from "@/lib/shows/draft-lineup";
import { fillEntryPages } from "@/lib/shows/draft-entry-page";
import { fillPanels } from "@/lib/shows/draft-panels";
import { fillRecordings } from "@/lib/shows/draft-recordings";
import { fillLyrics } from "@/lib/shows/draft-lyrics";
import { rebaseAfterSave } from "@/lib/shows/draft-rebase";
import { fillShowFields } from "@/lib/shows/draft-show";
import type { ShowEditData } from "@/lib/shows/edit-types";
import { recordDraftKey } from "@/lib/validation/drafts";

interface Docs {
  /** The stored show as the draft started from it. Each edit carries the version it read here. */
  base: DraftDoc;
  /** What the page shows: the base plus the draft's changes. */
  work: DraftDoc;
}

/** What the server keeps of a show draft: the base it started from, the working copy and the evidence. */
interface KeptShowDraft extends Docs {
  v: 1;
  choice: EvidenceChoice;
}

/** What a save needs to bring the draft up to date once the page reads the stored show again. */
interface Saved extends Docs {
  changes: Change[];
  keys: Set<string>;
  showAtSave: ShowEditData;
}

/** The kept draft of this show, or null. A draft of another shape counts as no draft. */
function keptOf(kept: unknown, showId: number): KeptShowDraft | null {
  if (kept === null || typeof kept !== "object") return null;
  const value = kept as Partial<KeptShowDraft>;
  return value.v === 1 && value.work?.showId === showId && value.base?.showId === showId && value.choice ? (value as KeptShowDraft) : null;
}

/** The edits and evidence of the ticked changes, or the reason they cannot be sent. */
function chosenEdits(changes: Change[], keys: ReadonlySet<string>, choice: EvidenceChoice) {
  const chosen = changes.filter((c) => keys.has(c.key));
  if (chosen.length === 0) return { error: "Tick at least one change." };
  const bad = chosen.find((c) => c.error);
  if (bad) return { error: `${bad.title}: ${bad.error}` };
  const picked = evidenceOf(choice);
  if ("error" in picked) return { error: picked.error };
  return { edits: editsOf(changes, keys), evidence: picked.evidence };
}

/** The draft as the page opened it: the kept one, or a fresh copy of the stored show. */
function useOpened(show: ShowEditData, kept: unknown) {
  // A draft kept before the lineup existed opens with its lineup filled from the stored show.
  const [start] = useState(() => {
    const found = keptOf(kept, show.id);
    if (!found) return null;
    const stored = draftOfData(show);
    // A draft kept before the one date box opens with its other show facts filled from the stored show.
    // A draft kept before the opened row held every segment field opens with them filled the same way.
    // A draft kept before the record panels opens with the stored panels and its show notes in the show's panel.
    // A draft kept before a set held its page text and public mark opens with the stored ones.
    // A draft kept before the entries held their page text and public mark (HSA-358) opens with the stored ones.
    // A draft kept before the recordings were edited here (HSA-360) opens with the stored ones.
    // A draft kept before the row's lyric records were edited here (HSA-372) opens with the stored ones.
    const fill = (doc: DraftDoc) => fillLyrics(fillRecordings(fillPanels(fillEntryPages(fillSetFields(fillSegmentValues(fillShowFields(fillLineup(doc, stored), stored), stored), stored), stored), stored), stored), stored);
    return { ...found, base: fill(found.base), work: fill(found.work) };
  });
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

  const changes = useMemo(
    () => buildChanges(docs.base, docs.work, show.setTypes, show.defaultWorkKindId, show.incompleteReasons, show.instruments, show.referenceKinds, show.lineupBands, show.linkSystems),
    [docs, show.setTypes, show.defaultWorkKindId, show.incompleteReasons, show.instruments, show.referenceKinds, show.lineupBands, show.linkSystems],
  );
  const marks = useMemo(() => marksOf(changes), [changes]);
  const ticked = useMemo(() => new Set(changes.filter((c) => !unticked.has(c.key)).map((c) => c.key)), [changes, unticked]);
  const body = useMemo(() => ({ v: 1, base: docs.base, work: docs.work, choice }), [docs, choice]);
  const keeper = useKeptDraft(ref, body, changes.length === 0, kept);

  // The review shows the server's preview of the ticked changes, made again when they change.
  const asked = reviewing ? chosenEdits(changes, ticked, choice) : null;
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
    const next = rebaseAfterSave(done.base, done.work, done.changes, done.keys, show);
    const stored = draftOfData(show);
    setDocs(next ?? { base: stored, work: stored });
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
    update: (change: (doc: DraftDoc) => DraftDoc) => {
      setFormError(null);
      setDocs((d) => ({ ...d, work: change(d.work) }));
    },
    changes,
    /** Keep the draft on the server now, before the editor leaves the page. */
    keep: keeper.flush,
    marks,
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
      const sent = chosenEdits(changes, ticked, choice);
      if ("error" in sent) return setFormError(sent.error ?? null);
      setFormError(null);
      keeper.flush();
      form.save({ ...sent, draft: ref, remainder: remainderOf() }, afterSave(ticked));
    },
    /** An undo saved a change: wait for the page to read the stored show again, then start the draft from it. */
    afterUndo: () => {
      undone.current = show;
      setSettling(true);
    },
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
