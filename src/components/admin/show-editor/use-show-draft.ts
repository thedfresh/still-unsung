"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { saveAdminChangesAction } from "@/app/admin/save-action";
import { useAdminSave } from "@/components/admin/use-admin-save";
import { evidenceOf, OWN_KNOWLEDGE, type EvidenceChoice } from "@/lib/evidence-choice";
import { describeStaleness, draftOfData, editsOf, marksOf, staleSince, toggleChange, type Change, type DraftDoc } from "@/lib/shows/draft";
import { buildChanges } from "@/lib/shows/draft-changes";
import { rebaseAfterSave } from "@/lib/shows/draft-rebase";
import type { ShowEditData } from "@/lib/shows/edit-types";
import { clearDraft, readDraft, writeDraft } from "./draft-storage";

interface Docs {
  /** The stored show as the draft started from it. Each edit carries the version it read here. */
  base: DraftDoc;
  /** What the page shows: the base plus the draft's changes. */
  work: DraftDoc;
}

/** What a save needs to bring the draft up to date once the page reads the stored show again. */
interface Saved extends Docs {
  changes: Change[];
  keys: Set<string>;
  showAtSave: ShowEditData;
}

/**
 * The state of the show editor's draft: the working copy, its changes, the browser's kept copy,
 * the evidence, and the save. Nothing saves except `save`, which sends the ticked changes as one
 * changeset through the shared admin save. Call it only in the browser: it reads the kept draft
 * when it starts.
 */
export function useShowDraft(show: ShowEditData) {
  const [kept] = useState(() => readDraft(show.id));
  const [docs, setDocs] = useState<Docs>(() => {
    if (kept) return { base: kept.base, work: kept.work };
    const stored = draftOfData(show);
    return { base: stored, work: stored };
  });
  const [choice, setChoice] = useState<EvidenceChoice>(kept?.choice ?? OWN_KNOWLEDGE);
  // What changed in the stored show since the kept draft began. The draft stays as it is.
  const [staleNote] = useState(() => {
    const stale = kept ? staleSince(kept.base, draftOfData(show)) : null;
    return stale ? describeStaleness(stale) : null;
  });
  const [restored, setRestored] = useState(kept !== null);
  const [reviewing, setReviewing] = useState(false);
  const [unticked, setUnticked] = useState<ReadonlySet<string>>(new Set());
  const [formError, setFormError] = useState<string | null>(null);
  // True from a good save until the page reads the stored show again.
  const [settling, setSettling] = useState(false);
  const saved = useRef<Saved | null>(null);
  const form = useAdminSave(saveAdminChangesAction);

  const changes = useMemo(() => buildChanges(docs.base, docs.work, show.setTypes, show.defaultWorkKindId, show.incompleteReasons), [docs, show.setTypes, show.defaultWorkKindId, show.incompleteReasons]);
  const marks = useMemo(() => marksOf(changes), [changes]);
  const ticked = useMemo(() => new Set(changes.filter((c) => !unticked.has(c.key)).map((c) => c.key)), [changes, unticked]);

  // Keep the draft in the browser. A draft with no change is not kept.
  useEffect(() => {
    if (changes.length === 0) clearDraft(show.id);
    else writeDraft(show.id, { v: 1, base: docs.base, work: docs.work, choice });
  }, [changes.length, docs, choice, show.id]);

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
  }, [show]);

  function save(keys: ReadonlySet<string>) {
    const chosen = changes.filter((c) => keys.has(c.key));
    if (chosen.length === 0) return setFormError("Tick at least one change.");
    const bad = chosen.find((c) => c.error);
    if (bad) return setFormError(`${bad.title}: ${bad.error}`);
    const picked = evidenceOf(choice);
    if ("error" in picked) return setFormError(picked.error);
    setFormError(null);
    const snapshot: Saved = { ...docs, changes, keys: new Set(keys), showAtSave: show };
    form.save({ edits: editsOf(changes, keys), evidence: picked.evidence }, () => {
      saved.current = snapshot;
      setSettling(true);
    });
  }

  function discard() {
    const stored = draftOfData(show);
    setDocs({ base: stored, work: stored });
    setUnticked(new Set());
    setReviewing(false);
    setRestored(false);
    setFormError(null);
    form.clear();
    clearDraft(show.id);
  }

  return {
    doc: docs.work,
    update: (change: (doc: DraftDoc) => DraftDoc) => {
      setFormError(null);
      setDocs((d) => ({ ...d, work: change(d.work) }));
    },
    changes,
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
    openReview: () => {
      form.clear();
      setFormError(null);
      setReviewing(true);
    },
    closeReview: () => setReviewing(false),
    busy: form.pending || settling,
    problems: [...(formError ? [formError] : []), ...form.messages],
    conflicts: form.conflicts,
    fail: setFormError,
    save,
    discard,
  };
}
