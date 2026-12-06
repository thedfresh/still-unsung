"use client";

import { useMemo, useState } from "react";
import { useRecordDraft } from "@/components/admin/record-editor/use-record-draft";
import { useServerReview } from "@/components/admin/drafts/use-server-review";
import type { Change } from "@/lib/changes/draft-change";
import { evidenceOf, type EvidenceChoice } from "@/lib/evidence-choice";
import { changeProblems, lyricsChanges, lyricsEdits } from "@/lib/lyrics/draft-changes";
import { draftOfLyrics, isCurrentDoc, type LyricsDoc, type LyricsEditData } from "@/lib/lyrics/draft";
import { draftRelabels } from "@/lib/lyrics/draft-places";
import type { Relabel } from "@/lib/lyrics/labels";
import { type DraftRef } from "@/lib/validation/drafts";

export interface LyricsDraft {
  ref: DraftRef;
  base: LyricsDoc;
  doc: LyricsDoc;
  update: (change: (doc: LyricsDoc) => LyricsDoc) => void;
  changes: Change[];
  /** The labels code proposes after a change of role or order (HSA-370); the save uses them. */
  relabels: Array<Relabel<string>>;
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
  // A kept draft from before places and passages joined the page is not restored (HSA-370).
  const usable = kept !== null && typeof kept === "object" && isCurrentDoc((kept as { work?: unknown }).work) && isCurrentDoc((kept as { base?: unknown }).base) ? kept : null;
  // The kept draft, its restore, its stale check and its discard are the record editors' one hook.
  const record = useRecordDraft<LyricsDoc>("lyrics", { id: data.workId, rev: data.workRev, draft: fresh }, usable);
  const { base, work: doc, evidence, ref } = record;
  const [problems, setProblems] = useState<string[]>([]);
  const review = useServerReview();
  const labels = useMemo(() => ({ evidenceKinds: data.evidenceKinds, referenceKinds: data.referenceKinds }), [data.evidenceKinds, data.referenceKinds]);
  const changes = useMemo(() => lyricsChanges(base, doc, labels), [base, doc, labels]);
  const relabels = useMemo(() => draftRelabels(base, doc), [base, doc]);

  const ask = (choice: EvidenceChoice) => {
    const found = changeProblems(changes);
    const proof = evidenceOf(choice);
    if ("error" in proof) found.push(proof.error);
    if (changes.length === 0) found.push("Nothing changed.");
    setProblems(found);
    if (found.length > 0 || "error" in proof) return review.close();
    record.flush();
    review.open({ edits: lyricsEdits(changes), evidence: proof.evidence, draft: ref });
  };

  return {
    ref,
    base,
    doc,
    update: (change) => {
      if (review.readout || review.pending) return;
      setProblems([]);
      record.setWork(change);
    },
    changes,
    relabels,
    evidence,
    setEvidence: (choice) => {
      record.setEvidence(choice);
      // The preview names its evidence: a new choice makes it again.
      if (review.readout) ask(choice);
    },
    restored: record.restored,
    stale: record.stale,
    keepProblem: record.problem,
    problems,
    review,
    openReview: () => ask(evidence),
    save: () => review.apply(),
    discard: () => {
      review.close();
      record.discard();
      setProblems([]);
    },
    keep: record.flush,
    busy: review.pending,
  };
}
