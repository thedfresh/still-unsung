"use client";

import { SHOW_CHANGE_BLOCKS, STANDALONE_NOT_CHANGED } from "@/lib/data/wording/joined";
import { useEffect, useMemo, useRef, useState } from "react";
import { discardDraftAction } from "@/app/admin/draft-action";
import { useKeptDraft } from "@/components/admin/drafts/use-kept-draft";
import { useServerReview } from "@/components/admin/drafts/use-server-review";
import { countedChanges } from "@/lib/order/row-changes";
import { lyricsPartOf, movedInShowDraft, rowPlaceWords, showChangeBlocks, showDraftChanges, showRowHref, withLyricsPart, type JoinedLyrics } from "@/lib/drafts/joined";
import { evidenceOf, OWN_KNOWLEDGE, type EvidenceChoice } from "@/lib/evidence-choice";
import { changeProblems, lyricsChanges } from "@/lib/lyrics/draft-changes";
import { draftOfLyrics, isCurrentDoc, type LyricsDoc, type LyricsEditData } from "@/lib/lyrics/draft";
import { draftRelabels } from "@/lib/lyrics/draft-places";
import { chosenEdits, draftOfData } from "@/lib/shows/draft";
import { openKeptShowDraft, type KeptShowDraft } from "@/lib/shows/draft-kept";
import type { ShowEditData } from "@/lib/shows/edit-types";
import { recordDraftKey } from "@/lib/validation/drafts";
import { useEvidenceHold } from "./use-evidence-hold";
import type { JoinedView, LyricsDraft } from "./use-lyrics-draft";

/** What the page reads when it opens from a show row (`?show=<id>&row=<key>`, HSA-373). */
export interface JoinedOpen {
  show: ShowEditData;
  /** "1981-03-14 · Test Hall": the show in the bar. */
  showLine: string;
  /** The key of the row the page was opened from; null when the address names none. */
  row: string | null;
  /** The show's kept draft, or null. */
  kept: unknown;
  /** The kept draft of this work's lyric page on its own (kind `lyrics`), or null. */
  standalone: unknown;
}


/** The base and working copy of a kept lyric page draft on its own, when it has a change; null otherwise. */
function standaloneOf(kept: unknown, labels: Parameters<typeof lyricsChanges>[2]): { base: LyricsDoc; work: LyricsDoc; count: number } | null {
  if (kept === null || typeof kept !== "object") return null;
  const { base, work } = kept as { base?: unknown; work?: unknown };
  if (!isCurrentDoc(base) || !isCurrentDoc(work)) return null;
  const count = lyricsChanges(base as LyricsDoc, work as LyricsDoc, labels).length;
  return count === 0 ? null : { base: base as LyricsDoc, work: work as LyricsDoc, count };
}

/** The show's draft as the page opened it: the kept one, or a fresh copy of the stored show. A lyric part of an older shape is dropped. */
function openBody(open: JoinedOpen, workId: number): KeptShowDraft {
  const stored = draftOfData(open.show);
  const body = openKeptShowDraft(open.kept, open.show) ?? { v: 1, base: stored, work: stored, choice: OWN_KNOWLEDGE };
  const part = lyricsPartOf(body.work, workId);
  return part && !(isCurrentDoc(part.base) && isCurrentDoc(part.work)) ? { ...body, work: withLyricsPart(body.work, workId, null) } : body;
}

/**
 * The lyric page's draft when it opens from a show row (HSA-373; lyrics design review, question
 * 1). The page keeps its draft inside the show's draft, kind `show`, under `lyrics[<work ID>]`:
 * the show editor then lets a row tick a variant declared here. Review and save lists the show's
 * changes and the work's together, and Save applies them as one changeset. The draft of the page
 * on its own (kind `lyrics`) is never lost silently: the page offers to carry it in or discard it.
 */
export function useJoinedLyricsDraft(data: LyricsEditData, open: JoinedOpen): LyricsDraft {
  const { show } = open;
  const fresh = useMemo(() => draftOfLyrics(data), [data]);
  const labels = useMemo(() => ({ evidenceKinds: data.evidenceKinds, referenceKinds: data.referenceKinds }), [data.evidenceKinds, data.referenceKinds]);
  const [body, setBody] = useState<KeptShowDraft>(() => openBody(open, data.workId));
  // True when the show's kept draft held a change of this work when the page opened.
  const [opened] = useState(() => {
    const kept = lyricsPartOf(body.work, data.workId);
    return !!kept && lyricsChanges(kept.base, kept.work, labels).length > 0;
  });
  const part = useMemo<JoinedLyrics>(() => lyricsPartOf(body.work, data.workId) ?? { title: data.title, base: fresh, work: fresh, evidenceKinds: data.evidenceKinds }, [body.work, data.workId, data.title, data.evidenceKinds, fresh]);
  const changes = useMemo(() => lyricsChanges(part.base, part.work, labels), [part, labels]);
  const relabels = useMemo(() => draftRelabels(part.base, part.work), [part]);
  const all = useMemo(() => showDraftChanges(show, body), [show, body]);
  const count = useMemo(() => countedChanges(all, movedInShowDraft(body)).count, [all, body]);
  const ref = useMemo(() => ({ kind: "show" as const, key: recordDraftKey(show.id) }), [show.id]);
  const keeper = useKeptDraft(ref, body, all.length === 0, open.kept);
  const review = useServerReview();
  const hold = useEvidenceHold(review);
  const [problems, setProblems] = useState<string[]>([]);
  const [standalone, setStandalone] = useState(() => standaloneOf(open.standalone, labels));
  const [standaloneProblem, setStandaloneProblem] = useState<string | null>(null);

  const setPart = (next: (part: JoinedLyrics) => JoinedLyrics | null) =>
    setBody((b) => {
      const now = lyricsPartOf(b.work, data.workId) ?? { title: data.title, base: fresh, work: fresh, evidenceKinds: data.evidenceKinds };
      const made = next(now);
      // A part with no change leaves the show's draft.
      const keep = made && JSON.stringify(made.work) !== JSON.stringify(made.base) ? made : null;
      return { ...b, work: withLyricsPart(b.work, data.workId, keep) };
    });

  const ask = (choice: EvidenceChoice) => {
    const sent = chosenEdits(all, new Set(all.map((c) => c.key)), choice);
    const found = changeProblems(all);
    if (found.length > 0 && showChangeBlocks(all)) found.push(SHOW_CHANGE_BLOCKS);
    if (all.length === 0) found.push("Nothing changed.");
    else if ("error" in sent && found.length === 0) found.push(sent.error!);
    setProblems(found);
    // An incomplete evidence choice keeps an open review open, with no preview, until it is complete.
    hold.setHeld("error" in evidenceOf(choice));
    if (found.length > 0 || "error" in sent) return review.close();
    keeper.flush();
    review.open({ edits: sent.edits, evidence: sent.evidence, draft: ref });
  };

  const dropStandalone = () => {
    void discardDraftAction({ ref: { kind: "lyrics", key: recordDraftKey(data.workId) } }).then((result) => {
      if (!result.ok) return setStandaloneProblem(STANDALONE_NOT_CHANGED);
      setStandaloneProblem(null);
      setStandalone(null);
    });
  };

  // Carrying in: the show's draft takes the part first. The page's own draft goes only after the
  // server holds the show's draft, so a failed keep never loses the change. The effect runs after
  // the keeper's own effect in the same commit, so the flush sees the part.
  const carrying = useRef(false);
  useEffect(() => {
    if (!carrying.current) return;
    carrying.current = false;
    void keeper.flush().then((kept) => {
      if (kept) dropStandalone();
      else setStandaloneProblem(STANDALONE_NOT_CHANGED);
    });
  });

  const place = open.row ? rowPlaceWords(body.work, open.row) : null;
  const joined: JoinedView = {
    back: { text: [open.showLine, place].filter(Boolean).join(" · "), href: open.row ? showRowHref(show.id, open.row) : `/admin/shows/${show.id}` },
    standalone: standalone && {
      count: standalone.count,
      carry: () => {
        carrying.current = true;
        setPart((p) => ({ ...p, base: standalone.base, work: standalone.work }));
      },
      discard: dropStandalone,
    },
    standaloneProblem,
  };

  return {
    ref,
    base: part.base,
    doc: part.work,
    update: (change) => {
      if (review.readout || review.pending) return;
      setProblems([]);
      setPart((p) => ({ ...p, work: change(p.work) }));
    },
    changes,
    relabels,
    evidence: body.choice,
    setEvidence: (choice) => {
      setBody((b) => ({ ...b, choice }));
      // The preview names its evidence: a new choice makes it again.
      if (hold.asksAgain) ask(choice);
    },
    restored: opened && changes.length > 0,
    stale: JSON.stringify(part.base) !== JSON.stringify(fresh),
    keepProblem: keeper.problem,
    problems,
    review,
    evidenceHeld: hold.held,
    closeReview: hold.closeReview,
    openReview: () => ask(body.choice),
    save: () => review.apply(),
    discard: () => {
      hold.closeReview();
      setProblems([]);
      setPart(() => null);
    },
    keep: keeper.flush,
    busy: review.pending,
    reviewChanges: all,
    count,
    joined,
  };
}
