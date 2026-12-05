"use client";

import { useId } from "react";
import { RecordPicker } from "@/components/admin/record-picker";
import type { DraftSegment } from "@/lib/shows/draft";
import { patchValues, setSpeaker } from "@/lib/shows/draft-details";
import { isTalk, SUMMARY_LIMIT, type SegmentDraft } from "@/lib/shows/edit-edits";
import { CERTAINTY, Choices } from "./choice-select";
import { Cite } from "./cite";
import { CheckField } from "@/components/admin/record-editor/controls";
import { FIELD, INPUT, SECTION_CARD, useEditor } from "./editor-context";
import { EXTENT } from "./segment-fields";

/** What each section of the opened row takes. */
export interface DetailProps {
  setKey: string;
  segment: DraftSegment;
  name: string;
}

/** Change some fields of the open row in the draft. */
export function useSetValues(setKey: string, key: string) {
  const { update } = useEditor();
  return (patch: Partial<SegmentDraft>) => update((d) => patchValues(d, setKey, key, patch));
}

/**
 * Spoken by, on any row: Robert Hunter by default (no person, or Hunter named by the import).
 * Someone else is named on the row; how sure offers "not sure" (probable, possible, not known).
 */
export function SpokenBy({ setKey, segment, name }: DetailProps) {
  const { update, hunter } = useEditor();
  const values = segment.values;
  const set = useSetValues(setKey, segment.key);
  return (
    <section aria-label={`Who spoke ${name}`} className={`${SECTION_CARD} flex flex-col gap-3`}>
      <h3 className="text-lg font-semibold">Spoken by</h3>
      <RecordPicker
        kind="person"
        label="Spoken by"
        value={values.deliveredBy}
        emptyText={`${hunter?.label ?? "Robert Hunter"} (the default)`}
        onChange={(choice) => update((d) => setSpeaker(d, setKey, segment.key, choice ? { id: choice.id, label: choice.label } : null))}
      />
      <Choices label="How sure of who spoke it" options={CERTAINTY} value={values.deliveredByCertainty} onChange={(v) => set({ deliveredByCertainty: v })} />
      <Cite recordKey={segment.key} name={name} aspect="SEGMENT_DELIVERED_BY" />
    </section>
  );
}

/** How it was played: extent, cuts, gaps, the portion note, how sure it was played, and the join to the next row. Talk has no extent or portion. */
export function HowItWasPlayed({ setKey, segment, name }: DetailProps) {
  const values = segment.values;
  const set = useSetValues(setKey, segment.key);
  const talk = isTalk(values, segment.newWork);
  return (
    <section aria-label={`How ${name} was played`} className={`${SECTION_CARD} flex flex-col gap-3`}>
      <h3 className="text-lg font-semibold">How it was played</h3>
      {talk ? null : (
        <>
          <Choices label="Extent" options={EXTENT} value={values.extent} onChange={(v) => set({ extent: v })} />
          <Cite recordKey={segment.key} name={name} aspect="SEGMENT_EXTENT" />
        </>
      )}
      <CheckField label="Cut at the start" checked={values.cutAtStart} onChange={(on) => set({ cutAtStart: on })} />
      <CheckField label="Cut at the end" checked={values.cutAtEnd} onChange={(on) => set({ cutAtEnd: on })} />
      <CheckField label="The recording has gaps" checked={values.hasGaps} onChange={(on) => set({ hasGaps: on })} />
      <Cite recordKey={segment.key} name={name} aspect="SEGMENT_CUT_MARKS" />
      {talk ? null : (
        <label className={FIELD}>
          Portion note (for example, last verse only)
          <input value={values.portionNote} onChange={(e) => set({ portionNote: e.target.value })} className={INPUT} />
        </label>
      )}
      <Choices label="How sure it was played" options={CERTAINTY} value={values.playedCertainty} onChange={(v) => set({ playedCertainty: v })} />
      <Cite recordKey={segment.key} name={name} aspect="SEGMENT_PLAYED" />
      <Choices
        label="After this row"
        options={[
          ["STOPS", "It stops"],
          ["RUNS_INTO", "It runs into the next row (segue)"],
        ]}
        value={values.joinsNext ? "RUNS_INTO" : "STOPS"}
        onChange={(v) => set({ joinsNext: v === "RUNS_INTO" })}
      />
      <Cite recordKey={segment.key} name={name} aspect="SEGMENT_JOIN" />
    </section>
  );
}

/** The words: the public summary with its count, the words as heard (private), who transcribed them, and the switch that lets them be shown. */
export function TheWords({ setKey, segment, name }: DetailProps) {
  const id = useId();
  const values = segment.values;
  const set = useSetValues(setKey, segment.key);
  return (
    <section aria-label={`The words of ${name}`} className={`${SECTION_CARD} flex flex-col gap-3`}>
      <h3 className="text-lg font-semibold">The words</h3>
      <label className={FIELD}>
        Summary (public)
        <textarea value={values.summary} onChange={(e) => set({ summary: e.target.value })} maxLength={SUMMARY_LIMIT} rows={2} aria-describedby={`${id}-count`} className={INPUT} />
      </label>
      <p id={`${id}-count`}>
        {values.summary.trim().length} of {SUMMARY_LIMIT} characters
      </p>
      <label className={FIELD}>
        Words as heard (private)
        <textarea value={values.wordsAsHeard} onChange={(e) => set({ wordsAsHeard: e.target.value })} rows={4} className={INPUT} />
      </label>
      <RecordPicker kind="person" label="Transcribed by" value={values.transcribedBy} emptyText="Nobody named" onChange={(choice) => set({ transcribedBy: choice ? { id: choice.id, label: choice.label } : null })} />
      <CheckField label="The words may be shown publicly" checked={values.wordsPublic} onChange={(on) => set({ wordsPublic: on })} />
      <Cite recordKey={segment.key} name={name} aspect="SEGMENT_WORDS" />
    </section>
  );
}
