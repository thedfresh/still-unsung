"use client";

import { useId } from "react";
import { RecordPicker } from "@/components/admin/record-picker";
import { Line, LineHint } from "@/components/admin/ui/compact";
import { CheckField } from "@/components/admin/record-editor/controls";
import { COMPACT_TEXTAREA_CLASS } from "@/components/admin/ui/styles";
import type { DraftSegment } from "@/lib/shows/draft";
import { patchValues, setSpeaker } from "@/lib/shows/draft-details";
import { SUMMARY_LIMIT, type SegmentDraft } from "@/lib/shows/edit-edits";
import { SHOW_ON_PAGE_LABEL } from "@/lib/shows/stage-talk";
import { HowSure } from "@/components/admin/ui/fact-line";
import { Cite } from "./cite";
import { useEditor, useNewPerson } from "./editor-context";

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


/** Who transcribed the words: a stored person, or a new one the save makes first. */
function TranscribedBy({ value, onChange }: { value: SegmentDraft["transcribedBy"]; onChange: (person: SegmentDraft["transcribedBy"]) => void }) {
  const newPerson = useNewPerson();
  return <RecordPicker kind="person" label="Transcribed by" value={value} emptyText="Nobody named" onChange={(choice) => onChange(choice ? { id: choice.id, label: choice.label } : null)} onNew={(typed) => onChange(newPerson(typed))} />;
}

/**
 * The words: the public summary with its count, the words as heard (private), who transcribed them,
 * the switch that lets them be shown, and for talk the switch that puts it in the Complete view's Stage talk.
 */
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
      {/* Only talk has a place in Stage talk (item 216); a stored flag on another row still shows, so it can be cleared. */}
      {(values.delivery === "SPOKEN" || values.onShowPage) && (
        <Line label="">
          <Check label={SHOW_ON_PAGE_LABEL} checked={values.onShowPage} onChange={(on) => set({ onShowPage: on })} />
        </Line>
      )}
    </section>
  );
}
