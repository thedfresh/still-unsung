"use client";

import { useMemo, useState } from "react";
import { useKeptDraft } from "@/components/admin/drafts/use-kept-draft";
import { useServerReview } from "@/components/admin/drafts/use-server-review";
import type { Change } from "@/lib/changes/draft-change";
import { OWN_KNOWLEDGE, evidenceOf, type EvidenceChoice } from "@/lib/evidence-choice";
import { changeProblems, lyricsChanges, lyricsEdits } from "@/lib/lyrics/draft-changes";
import { draftOfLyrics, type LyricsDoc, type LyricsEditData } from "@/lib/lyrics/draft";
import { recordDraftKey, type DraftRef } from "@/lib/validation/drafts";

/** What the server keeps of the lyric page's draft. */
interface KeptLyricsDraft {
  v: 1;
  base: LyricsDoc;
  work: LyricsDoc;
  evidence: EvidenceChoice;
}

function keptOf(kept: unknown, workId: number): KeptLyricsDraft | null {
  if (kept === null || typeof kept !== "object") return null;
  const value = kept as Partial<KeptLyricsDraft>;
  return value.v === 1 && value.base?.workId === workId && value.work?.workId === workId && value.evidence ? (value as KeptLyricsDraft) : null;
}

export interface LyricsDraft {
  ref: DraftRef;
  base: LyricsDoc;
  doc: LyricsDoc;
  update: (change: (doc: LyricsDoc) => LyricsDoc) => void;
  changes: Change[];
  evidence: EvidenceChoice;
  setEvidence: (choice: EvidenceChoice) => void;
  /** True when the page opened a kept draft with a change in it. */
  restored: boolean;
  /** True when the stored work is newer than the draft: a save shows both versions. */
  stale: boolean;
  /** One plain message while the server could not keep the draft; null otherwise. */
  keepProblem: string | null;
  /** Problems found before the review: a change that cannot save, no evidence, nothing changed. */
  problems: string[];
  review: ReturnType<typeof useServerReview>;
  /** Open the review: the server's preview of every change. */
  openReview: () => void;
  /** Apply the preview shown, as one change. */
  save: () => void;
  discard: () => void;
  /** Keep the draft on the server now: before the page leaves for an undo. */
  keep: () => void;
  busy: boolean;
}

/**
 * The lyric page's draft (HSA-369), kept on the server through the one draft hook under the
 * kind `lyrics` and the work's ID. Every change goes into the draft; nothing saves on its own.
 * Review and save asks the server for the preview of every change, and Save applies it.
 */
export function useLyricsDraft(data: LyricsEditData, kept: unknown): LyricsDraft {
  const fresh = useMemo(() => draftOfLyrics(data), [data]);
  const [start] = useState(() => keptOf(kept, data.workId));
  const [base, setBase] = useState<LyricsDoc>(start?.base ?? fresh);
  const [doc, setDoc] = useState<LyricsDoc>(start?.work ?? fresh);
  const [evidence, setEvidenceState] = useState<EvidenceChoice>(start?.evidence ?? OWN_KNOWLEDGE);
  const [restored, setRestored] = useState(start !== null);
  const [problems, setProblems] = useState<string[]>([]);
  const review = useServerReview();
  const labels = useMemo(() => ({ evidenceKinds: data.evidenceKinds, referenceKinds: data.referenceKinds }), [data.evidenceKinds, data.referenceKinds]);
  const changes = useMemo(() => lyricsChanges(base, doc, labels), [base, doc, labels]);
  const ref = useMemo<DraftRef>(() => ({ kind: "lyrics", key: recordDraftKey(data.workId) }), [data.workId]);
  const body = useMemo<KeptLyricsDraft>(() => ({ v: 1, base, work: doc, evidence }), [base, doc, evidence]);
  const keeper = useKeptDraft(ref, body, changes.length === 0, kept);

  const ask = (choice: EvidenceChoice) => {
    const found = changeProblems(changes);
    const proof = evidenceOf(choice);
    if ("error" in proof) found.push(proof.error);
    if (changes.length === 0) found.push("Nothing changed.");
    setProblems(found);
    if (found.length > 0 || "error" in proof) return review.close();
    keeper.flush();
    review.open({ edits: lyricsEdits(changes), evidence: proof.evidence, draft: ref });
  };

  return {
    ref,
    base,
    doc,
    update: (change) => {
      if (review.readout || review.pending) return;
      setProblems([]);
      setDoc((current) => change(current));
    },
    changes,
    evidence,
    setEvidence: (choice) => {
      setEvidenceState(choice);
      // The preview names its evidence: a new choice makes it again.
      if (review.readout) ask(choice);
    },
    restored: restored && changes.length > 0,
    stale: JSON.stringify(base) !== JSON.stringify(fresh),
    keepProblem: keeper.problem,
    problems,
    review,
    openReview: () => ask(evidence),
    save: () => review.apply(),
    discard: () => {
      review.close();
      keeper.discard();
      setBase(fresh);
      setDoc(fresh);
      setProblems([]);
      setRestored(false);
    },
    keep: keeper.flush,
    busy: review.pending,
  };
}
