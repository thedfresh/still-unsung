"use client";

import { useMemo, useState } from "react";
import { useRecordDraft } from "@/components/admin/record-editor/use-record-draft";
import { useServerReview } from "@/components/admin/drafts/use-server-review";
import type { Change } from "@/lib/changes/draft-change";
import { evidenceOf, type EvidenceChoice } from "@/lib/evidence-choice";
import { changeProblems, lyricsChanges, lyricsEdits } from "@/lib/lyrics/draft-changes";
import { draftOfLyrics, isCurrentDoc, type LyricsDoc, type LyricsEditData } from "@/lib/lyrics/draft";
import { draftRelabels } from "@/lib/lyrics/draft-places";
import { countedChanges, movedInDraft } from "@/lib/order/row-changes";
import type { Relabel } from "@/lib/lyrics/labels";
import { useEvidenceHold } from "./use-evidence-hold";
import type { PersonPick } from "@/lib/people/new-person";
import type { SourcePick } from "@/lib/sources/new-source";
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
  /**
   * Every new source and person made in this session, so two cite forms never take one placeholder.
   * Filled as records are made; never read to draw. The lyric page inside a show draft has none:
   * its placeholders would meet the show's, so its cite forms make no new source or person there.
   */
  madeNew?: { sources: SourcePick[]; people: PersonPick[] };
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
  /** True while the open review waits for a complete evidence choice: the review stays open, with no preview. */
  evidenceHeld: boolean;
  /** Close the review and drop its preview. */
  closeReview: () => void;
  /** Apply the preview shown, as one change. */
  save: () => void;
  discard: () => void;
  /** Keep the draft on the server now: before the page leaves for an undo, or for the show (HSA-373). Settles when the server answered. */
  keep: () => Promise<boolean>;
  busy: boolean;
  /** What Review and save lists and saves: the page's changes, or, opened from a show, the show draft's changes too (HSA-373). */
  reviewChanges: Change[];
  /** How many of `reviewChanges` the user made: a move of one place is one, whatever the save renumbers (HSA-528). */
  count: number;
  /** Set when the page was opened from a show row: the show's draft holds this page's draft (HSA-373). */
  joined: JoinedView | null;
}

/** What the page shows when it was opened from a show row (HSA-373). */
export interface JoinedView {
  /** "1981-03-14 · Test Hall · set 1, row 2", and the show editor with that row open. */
  back: { text: string; href: string };
  /** A draft of this work from the lyric page on its own, which the show's draft does not hold; null when none. */
  standalone: { count: number; carry: () => void; discard: () => void } | null;
  /** One plain message when a step on the page alone's draft failed; null otherwise. */
  standaloneProblem: string | null;
}

/**
 * The lyric page's draft (HSA-369), kept on the server through the one draft hook under the
 * kind `lyrics` and the work's ID. Every change goes into the draft; nothing saves on its own.
 * Review and save asks the server for the preview of every change, and Save applies it.
 */
export function useLyricsDraft(data: LyricsEditData, kept: unknown): LyricsDraft {
  const fresh = useMemo(() => draftOfLyrics(data), [data]);
  // A kept draft from before places and passages joined the page is not restored (HSA-370).
  // The lyric doc did not change shape when the record drafts went to version 2 (HSA-454): a kept draft of version 1 opens as it is.
  const usable = kept !== null && typeof kept === "object" && isCurrentDoc((kept as { work?: unknown }).work) && isCurrentDoc((kept as { base?: unknown }).base) ? { ...kept, v: 2 } : null;
  // The kept draft, its restore, its stale check and its discard are the record editors' one hook.
  const record = useRecordDraft<LyricsDoc>("lyrics", { id: data.workId, rev: data.workRev, draft: fresh }, usable, false);
  const { base, work: doc, evidence, ref } = record;
  const [problems, setProblems] = useState<string[]>([]);
  const [madeNew] = useState<LyricsDraft["madeNew"]>(() => ({ sources: [], people: [] }));
  const review = useServerReview();
  const hold = useEvidenceHold(review);
  const labels = useMemo(() => ({ evidenceKinds: data.evidenceKinds, referenceKinds: data.referenceKinds }), [data.evidenceKinds, data.referenceKinds]);
  const changes = useMemo(() => lyricsChanges(base, doc, labels), [base, doc, labels]);
  const relabels = useMemo(() => draftRelabels(base, doc), [base, doc]);
  const count = useMemo(() => countedChanges(changes, movedInDraft(base, doc).keys()).count, [changes, base, doc]);

  const ask = (choice: EvidenceChoice) => {
    const found = changeProblems(changes);
    const proof = evidenceOf(choice);
    if ("error" in proof) found.push(proof.error);
    if (changes.length === 0) found.push("Nothing changed.");
    setProblems(found);
    // An incomplete evidence choice keeps an open review open, with no preview, until it is complete.
    hold.setHeld("error" in proof);
    if (found.length > 0 || "error" in proof) return review.close();
    record.flush();
    review.open({ edits: lyricsEdits(changes), evidence: proof.evidence, draft: ref });
  };

  return {
    ref,
    madeNew,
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
      if (hold.asksAgain) ask(choice);
    },
    restored: record.restored,
    stale: record.stale,
    keepProblem: record.problem,
    problems,
    review,
    evidenceHeld: hold.held,
    closeReview: hold.closeReview,
    openReview: () => ask(evidence),
    save: () => review.apply(),
    discard: () => {
      hold.closeReview();
      record.discard();
      setProblems([]);
    },
    keep: record.flush,
    busy: review.pending,
    reviewChanges: changes,
    count,
    joined: null,
  };
}
