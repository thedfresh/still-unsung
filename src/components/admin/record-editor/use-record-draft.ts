"use client";

import { useMemo, useState } from "react";
import { useKeptDraft } from "@/components/admin/drafts/use-kept-draft";
import { OWN_KNOWLEDGE, type EvidenceChoice } from "@/lib/evidence-choice";
import { recordDraftKey, type DraftKind, type DraftRef } from "@/lib/validation/drafts";

/** What the server keeps of a record editor's draft. */
interface KeptRecordDraft<D> {
  /** 2: notes, citations and mentions are the show editor's rows (HSA-454); a draft of version 1 holds the old rows and is not opened. */
  v: 2;
  /** The record as the draft read it: the edits carry its `rev`. */
  rev: number;
  base: D;
  work: D;
  evidence: EvidenceChoice;
}

function keptOf<D>(kept: unknown): KeptRecordDraft<D> | null {
  if (kept === null || typeof kept !== "object") return null;
  const value = kept as Partial<KeptRecordDraft<D>>;
  return value.v === 2 && typeof value.rev === "number" && value.base !== undefined && value.work !== undefined && value.evidence ? (value as KeptRecordDraft<D>) : null;
}

/** The same record, whatever the order of its fields: the database gives a kept draft back with its fields in its own order. */
const inOrder = (_key: string, value: unknown) =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))) : value;
const sameRecord = (a: unknown, b: unknown) => JSON.stringify(a, inOrder) === JSON.stringify(b, inOrder);

export interface RecordDraft<D> {
  ref: DraftRef;
  /** What the form shows. */
  work: D;
  setWork: (change: (draft: D) => D) => void;
  /** The record as the draft read it, and its `rev`: the edits are built against them. */
  base: D;
  rev: number;
  evidence: EvidenceChoice;
  setEvidence: (choice: EvidenceChoice) => void;
  /** True while the draft differs from the record it read: a step to another record waits (HSA-404). */
  unsaved: boolean;
  /** True when the page opened a kept draft with a change in it. */
  restored: boolean;
  /** True when the server holds a draft this editor cannot read (an older shape). The draft stays until the curator discards it. */
  unreadable: boolean;
  /** True when the stored record is newer than the draft. A save then shows both versions. */
  stale: boolean;
  /** Keep the draft now, before a save. */
  flush: () => Promise<boolean>;
  /** One plain message while the server could not keep the draft; null otherwise. */
  problem: string | null;
  /** Drop the draft and start again from the stored record. */
  discard: () => void;
}

/**
 * The draft of a record editor (work, person, band, place, source), kept on the server through
 * the one draft hook. A kept draft opens as it was left, against the record as it was read; when
 * the record changed since, the editor says so before the review.
 */
export function useRecordDraft<D>(kind: DraftKind, data: { id: number; rev: number; draft: D }, kept: unknown, holdUnreadable = true): RecordDraft<D> {
  const [start] = useState(() => keptOf<D>(kept));
  const [read, setRead] = useState(() => ({ base: start?.base ?? data.draft, rev: start?.rev ?? data.rev }));
  const [work, setWork] = useState<D>(start?.work ?? data.draft);
  const [evidence, setEvidence] = useState<EvidenceChoice>(start?.evidence ?? OWN_KNOWLEDGE);
  const [restored, setRestored] = useState(start !== null);
  // A kept draft that is not readable stays on the server: the editor keeps nothing over it until Discard.
  const [unreadable, setUnreadable] = useState(() => holdUnreadable && start === null && kept !== null && kept !== undefined);
  const ref = useMemo(() => ({ kind, key: recordDraftKey(data.id) }), [kind, data.id]);
  const body = useMemo<KeptRecordDraft<D>>(() => ({ v: 2, rev: read.rev, base: read.base, work, evidence }), [read, work, evidence]);
  const empty = JSON.stringify(work) === JSON.stringify(read.base);
  const keeper = useKeptDraft(ref, unreadable ? kept : body, unreadable ? false : empty, kept);
  return {
    ref,
    work,
    setWork,
    base: read.base,
    rev: read.rev,
    evidence,
    setEvidence,
    unreadable,
    unsaved: !empty,
    restored: restored && !empty,
    // A part of the record (a name, a member) has its own `rev`: compare the whole read too.
    stale: read.rev !== data.rev || !sameRecord(read.base, data.draft),
    flush: keeper.flush,
    problem: keeper.problem,
    discard: () => {
      keeper.discard();
      setRead({ base: data.draft, rev: data.rev });
      setWork(data.draft);
      setRestored(false);
      setUnreadable(false);
    },
  };
}
