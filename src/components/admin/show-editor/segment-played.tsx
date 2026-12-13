"use client";

import { useId } from "react";
import { RecordPicker } from "@/components/admin/record-picker";
import { Line, LineHint, Segmented } from "@/components/admin/ui/compact";
import { CheckField } from "@/components/admin/record-editor/controls";
import { COMPACT_INPUT_CLASS, COMPACT_TEXTAREA_CLASS } from "@/components/admin/ui/styles";
import type { DraftSegment } from "@/lib/shows/draft";
import { patchValues, setDelivery, setSpeaker } from "@/lib/shows/draft-details";
import { isTalk, SUMMARY_LIMIT, type SegmentDraft } from "@/lib/shows/edit-edits";
import { HowSure } from "@/components/admin/ui/fact-line";
import { Cite } from "./cite";
import { useEditor, useNewPerson } from "./editor-context";
import { deliveryChoices, EXTENT } from "./segment-fields";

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

/** A compact check box with its label. */
function Check(props: { label: string; checked: boolean; onChange: (on: boolean) => void }) {
  return <CheckField {...props} compact />;
}

/**
 * Spoken by, on any row: Robert Hunter by default (no person, or Hunter named by the import).
 * Someone else is named on the row; how sure offers "not sure" (probable, possible, not known).
 */
export function SpokenBy({ setKey, segment, name }: DetailProps) {
  const { update, hunter } = useEditor();
  const newPerson = useNewPerson();
  const values = segment.values;
  const set = useSetValues(setKey, segment.key);
  return (
    <section aria-label={`Who spoke ${name}`}>
      <RecordPicker
        kind="person"
        label="Spoken by"
        value={values.deliveredBy}
        emptyText={`${hunter?.label ?? "Robert Hunter"} (the default)`}
        after={
          <>
            <HowSure fact="who spoke it" value={values.deliveredByCertainty} onChange={(v) => set({ deliveredByCertainty: v })} />
            <Cite recordKey={segment.key} name={name} aspect="SEGMENT_DELIVERED_BY" />
          </>
        }
        onChange={(choice) => update((d) => setSpeaker(d, setKey, segment.key, choice ? { id: choice.id, label: choice.label } : null))}
        onNew={(typed) => update((d) => setSpeaker(d, setKey, segment.key, newPerson(typed)))}
      />
    </section>
  );
}

const JOIN = [
  ["STOPS", "It stops"],
  ["RUNS_INTO", "It runs into the next row (segue)"],
] as const;

/**
 * How it was played, one line each: the delivery, the extent, the join to the next row (button
 * rows), the cuts and gaps, and how sure it was played with the portion note. Talk has no extent
 * or portion.
 */
export function HowItWasPlayed({ setKey, segment, name }: DetailProps) {
  const { update, pending } = useEditor();
  const values = segment.values;
  const set = useSetValues(setKey, segment.key);
  const talk = isTalk(values, segment.newWork);
  const cutsId = useId();
  return (
    <section aria-label={`How ${name} was played`} className="flex flex-col gap-1">
      <Segmented label="Delivery" options={deliveryChoices(segment.workDefaultDelivery)} value={values.delivery} disabled={pending} onChange={(v) => update((d) => setDelivery(d, setKey, segment.key, v))} />
      {talk ? null : <Segmented label="Extent" options={EXTENT} value={values.extent} disabled={pending} onChange={(v) => set({ extent: v })} after={<Cite recordKey={segment.key} name={name} aspect="SEGMENT_EXTENT" />} />}
      <Segmented
        disabled={pending}
        label="After this row"
        options={JOIN}
        value={values.joinsNext ? "RUNS_INTO" : "STOPS"}
        onChange={(v) => set({ joinsNext: v === "RUNS_INTO" })}
        after={<Cite recordKey={segment.key} name={name} aspect="SEGMENT_JOIN" />}
      />
      <div role="group" aria-labelledby={cutsId}>
        <Line label="Cuts and gaps" labelId={cutsId}>
          <Check label="Cut at the start" checked={values.cutAtStart} onChange={(on) => set({ cutAtStart: on })} />
          <Check label="Cut at the end" checked={values.cutAtEnd} onChange={(on) => set({ cutAtEnd: on })} />
          <Check label="The recording has gaps" checked={values.hasGaps} onChange={(on) => set({ hasGaps: on })} />
          <Cite recordKey={segment.key} name={name} aspect="SEGMENT_CUT_MARKS" />
        </Line>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
        <HowSure fact="it was played" value={values.playedCertainty} onChange={(v) => set({ playedCertainty: v })} />
        {/* The mark sits in the wrapping line, so its form opens on a line of its own, not squeezed beside the choice. */}
        <Cite recordKey={segment.key} name={name} aspect="SEGMENT_PLAYED" />
        {talk ? null : <PortionNote value={values.portionNote} onChange={(portionNote) => set({ portionNote })} />}
      </div>
    </section>
  );
}

/** The portion note: its label, then a box that fills the rest of the line. */
function PortionNote({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <span className="flex min-w-0 flex-1 basis-80 items-center gap-2">
      <label htmlFor={id} className="text-small font-semibold text-body">
        Portion note (for example, last verse only)
      </label>
      <input id={id} value={value} onChange={(e) => onChange(e.target.value)} className={`${COMPACT_INPUT_CLASS} w-0 min-w-24 flex-1`} />
    </span>
  );
}

/** Who transcribed the words: a stored person, or a new one the save makes first. */
function TranscribedBy({ value, onChange }: { value: SegmentDraft["transcribedBy"]; onChange: (person: SegmentDraft["transcribedBy"]) => void }) {
  const newPerson = useNewPerson();
  return <RecordPicker kind="person" label="Transcribed by" value={value} emptyText="Nobody named" onChange={(choice) => onChange(choice ? { id: choice.id, label: choice.label } : null)} onNew={(typed) => onChange(newPerson(typed))} />;
}

/** The words: the public summary with its count, the words as heard (private), who transcribed them, and the switch that lets them be shown. */
export function TheWords({ setKey, segment, name }: DetailProps) {
  const id = useId();
  const values = segment.values;
  const set = useSetValues(setKey, segment.key);
  return (
    <section aria-label={`The words of ${name}`} className="flex flex-col gap-1">
      <Line
        label="Summary (public)"
        htmlFor={`${id}-summary`}
        hint={
          <LineHint id={`${id}-count`}>
            {values.summary.trim().length} of {SUMMARY_LIMIT} characters
          </LineHint>
        }
      >
        <textarea id={`${id}-summary`} value={values.summary} onChange={(e) => set({ summary: e.target.value })} maxLength={SUMMARY_LIMIT} rows={1} aria-describedby={`${id}-count`} className={COMPACT_TEXTAREA_CLASS} />
      </Line>
      <Line label="Words as heard (private)" htmlFor={`${id}-heard`}>
        <textarea id={`${id}-heard`} value={values.wordsAsHeard} onChange={(e) => set({ wordsAsHeard: e.target.value })} rows={2} className={COMPACT_TEXTAREA_CLASS} />
      </Line>
      <TranscribedBy value={values.transcribedBy} onChange={(transcribedBy) => set({ transcribedBy })} />
      <Line label="">
        <Check label="The words may be shown publicly" checked={values.wordsPublic} onChange={(on) => set({ wordsPublic: on })} />
        <Cite recordKey={segment.key} name={name} aspect="SEGMENT_WORDS" />
      </Line>
    </section>
  );
}
