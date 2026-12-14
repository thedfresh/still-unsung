"use client";

import { useState } from "react";
import { RecordPicker } from "@/components/admin/record-picker";
import { Line } from "@/components/admin/ui/compact";
import { HINT_CLASS, TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import { setWork } from "@/lib/shows/draft-details";
import { chooseNewWork } from "@/lib/shows/draft-rows";
import { NEW_RECORD_ID } from "@/lib/records/new-records";
import type { EditChoice } from "@/lib/shows/edit-types";
import { rowState } from "@/lib/shows/setlist-row";
import { WORDS_VERSION_LOCKED } from "@/lib/data/wording/passages";
import { wordsVersionLocked } from "@/lib/shows/draft-lyrics";
import type { SegmentDraft } from "@/lib/shows/edit-edits";
import { HowSure } from "@/components/admin/ui/fact-line";
import { Cite } from "./cite";
import { useEditor } from "./editor-context";
import { useSetValues, type DetailProps } from "./segment-played";
import { VersionChoices } from "./version-choices";

/** Where the words or tune come from, on half a line; clearing it also clears its hidden "how sure". */
function SourceWork({ label, value, certainty, onPick, onCertainty }: { label: string; value: EditChoice | null; certainty: string; onPick: (work: EditChoice | null) => void; onCertainty: (v: string) => void }) {
  return (
    // No "+ New": the draft makes a new work only as the row's own work.
    <RecordPicker
      kind="work"
      label={label}
      value={value}
      emptyText="The work's own"
      after={value ? <HowSure fact={label.toLowerCase()} value={certainty} onChange={onCertainty} /> : null}
      onChange={(choice) => onPick(choice ? { id: choice.id, label: choice.label } : null)}
    />
  );
}

/**
 * The work, or talk with "it recites a work…": a talk row has no work until it recites one. One
 * line at the top of the segment panel: the work's title as its link, "Find work" and "Clear
 * work", how sure, and the cite mark.
 */
export function TheWork({ setKey, segment, name }: DetailProps) {
  const { update } = useEditor();
  const [reciting, setReciting] = useState(false);
  const values = segment.values;
  const set = useSetValues(setKey, segment.key);
  const state = rowState(segment);
  const cite = <Cite recordKey={segment.key} name={name} aspect="SEGMENT_IDENTIFICATION" />;
  const pick = (choice: { id: number; label: string } | null) => update((d) => setWork(d, setKey, segment.key, choice ? { id: choice.id, label: choice.label } : null));
  if (state === "talk" && !reciting) {
    return (
      <Line label="Work">
        <span className="text-small">Talk: no work.</span>
        <button type="button" className={TEXT_BUTTON_CLASS} onClick={() => setReciting(true)}>
          It recites a work…
        </button>
        {cite}
      </Line>
    );
  }
  return (
    <RecordPicker
      kind="work"
      label={state === "talk" ? "Work it recites" : "Work"}
      // A work the save makes shows as "<title> (new work)".
      value={state === "newWork" ? { id: NEW_RECORD_ID, label: segment.workLabel ?? "" } : values.workId === null ? null : { id: values.workId, label: segment.workLabel ?? "" }}
      emptyText={values.delivery === "SPOKEN" ? "No work (talk)" : "No work (unknown song)"}
      after={
        <>
          {values.workId !== null || state === "newWork" ? <HowSure fact="the work" value={values.workCertainty} onChange={(v) => set({ workCertainty: v })} /> : null}
          {cite}
        </>
      }
      onChange={pick}
      // A talk row recites a stored work only: the draft makes a new work for a song row.
      onNew={state === "talk" ? undefined : (typed) => update((d) => chooseNewWork(d, setKey, segment.key, typed))}
    />
  );
}

/**
 * The version of the words, in the "Words sung" card's strip (HSA-534). A row ticks only variants
 * of its words version (HSA-372), so the version waits until the ticks come off.
 */
export function WordsVersion({ setKey, segment, name }: DetailProps) {
  const { fail } = useEditor();
  const values = segment.values;
  const set = useSetValues(setKey, segment.key);
  const locked = wordsVersionLocked(segment);
  const setVersion = (patch: Partial<SegmentDraft>) => {
    if (locked && patch.wordsVersion !== undefined && patch.wordsVersion?.id !== values.wordsVersion?.id) return fail(WORDS_VERSION_LOCKED);
    set(patch);
  };
  return (
    <span className="flex min-w-0 flex-col gap-1 font-normal text-ink">
      <VersionChoices only="WORDS" segment={segment} onChange={setVersion} after={<Cite recordKey={segment.key} name={name} aspect="SEGMENT_VERSION" context="words from, tune from, versions" />} />
      {locked ? <span className={HINT_CLASS}>{WORDS_VERSION_LOCKED}</span> : null}
    </span>
  );
}

/** Where the words and tune come from, and the version of the tune: the work's facts in "How it was played" (HSA-534). */
export function WordsSources({ setKey, segment, name }: DetailProps) {
  const values = segment.values;
  const set = useSetValues(setKey, segment.key);
  return (
    <section aria-label={`What ${name} is`} className="flex flex-col gap-1">
      <SourceWork label="Words from" value={values.wordsFrom} certainty={values.wordsFromCertainty} onPick={(work) => set(work ? { wordsFrom: work } : { wordsFrom: null, wordsFromCertainty: "CONFIRMED" })} onCertainty={(v) => set({ wordsFromCertainty: v })} />
      <SourceWork label="Tune from" value={values.tuneFrom} certainty={values.tuneFromCertainty} onPick={(work) => set(work ? { tuneFrom: work } : { tuneFrom: null, tuneFromCertainty: "CONFIRMED" })} onCertainty={(v) => set({ tuneFromCertainty: v })} />
      <VersionChoices only="TUNE" segment={segment} onChange={set} />
    </section>
  );
}
