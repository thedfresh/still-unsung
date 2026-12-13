"use client";

import { useId, useState, type ReactNode } from "react";
import { RecordPicker } from "@/components/admin/record-picker";
import { Line } from "@/components/admin/ui/compact";
import { HINT_CLASS, TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import { SMALL_HEADING } from "@/components/ui/styles";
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
import { BUTTON, useEditor } from "./editor-context";
import { RecordFooter } from "./record-footer";
import { RowChips } from "./row-chips";
import { HowItWasPlayed, SpokenBy, TheWords, useSetValues, type DetailProps } from "./segment-played";
import { SegmentWho } from "./segment-who";
import { SegmentWords } from "./segment-words";
import { useWorkPassages } from "./use-work-passages";
import { ShowPanel } from "./show-panel";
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
 * line: the work's title as its link, "Find work" and "Clear work", how sure, and the cite mark.
 */
function TheWork({ setKey, segment, cite }: Omit<DetailProps, "name"> & { cite: ReactNode }) {
  const { update } = useEditor();
  const [reciting, setReciting] = useState(false);
  const values = segment.values;
  const set = useSetValues(setKey, segment.key);
  const state = rowState(segment);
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
    <>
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
    </>
  );
}

/** What it is: the work with how sure; where the words and tune come from (one line); the versions (the next line). */
function WhatItIs({ setKey, segment, name }: DetailProps) {
  const { fail } = useEditor();
  const values = segment.values;
  const set = useSetValues(setKey, segment.key);
  // HSA-372: a row ticks only variants of its words version, so the version waits until the ticks come off.
  const locked = wordsVersionLocked(segment);
  const setVersions = (patch: Partial<SegmentDraft>) => {
    if (locked && patch.wordsVersion !== undefined && patch.wordsVersion?.id !== values.wordsVersion?.id) return fail(WORDS_VERSION_LOCKED);
    set(patch);
  };
  return (
    <section aria-label={`What ${name} is`} className="flex flex-col gap-1">
      <TheWork setKey={setKey} segment={segment} cite={<Cite recordKey={segment.key} name={name} aspect="SEGMENT_IDENTIFICATION" />} />
      {/* Each half is as wide as its content, so both fit one line beside a scrollbar at 1440 px (HSA-362). */}
      <div className="grid min-w-0 gap-x-4 gap-y-1 md:grid-cols-[auto_auto] md:justify-start">
        <SourceWork label="Words from" value={values.wordsFrom} certainty={values.wordsFromCertainty} onPick={(work) => set(work ? { wordsFrom: work } : { wordsFrom: null, wordsFromCertainty: "CONFIRMED" })} onCertainty={(v) => set({ wordsFromCertainty: v })} />
        <SourceWork label="Tune from" value={values.tuneFrom} certainty={values.tuneFromCertainty} onPick={(work) => set(work ? { tuneFrom: work } : { tuneFrom: null, tuneFromCertainty: "CONFIRMED" })} onCertainty={(v) => set({ tuneFromCertainty: v })} />
      </div>
      <VersionChoices segment={segment} onChange={setVersions} after={<Cite recordKey={segment.key} name={name} aspect="SEGMENT_VERSION" context="words from, tune from, versions" />} />
      {locked ? <p className={HINT_CLASS}>{WORDS_VERSION_LOCKED}</p> : null}
    </section>
  );
}

/** One band of the opened row: a small label on the left, its controls on the right. */
function Band({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="grid gap-1 border-t border-line pt-2 md:grid-cols-[5rem_minmax(0,1fr)] md:gap-3">
      <h3 id={id} className={`pt-2 ${SMALL_HEADING}`}>
        {label}
      </h3>
      <div className="flex min-w-0 flex-col gap-2">{children}</div>
    </div>
  );
}

/**
 * The opened row (HSA-229, HSA-349): the chevron, "Details" in the row's menu, or Enter on the
 * chevron opens it under the row's line, at the full width of the setlist, and one row is open at
 * a time. Four bands: What, How, Who, and Words & notes, of compact lines (HSA-361), then the
 * record footer (HSA-351): the row's public mark and page text, with Close on its line. Every change
 * goes into the draft at once, so the row's chips, listed at the top, follow it. On a wide screen
 * the details are never taller than the setlist column: they scroll in their own box, and the
 * row's line stays above them. Nothing slides under the line, so a control that takes the focus
 * is never hidden.
 */
export function SegmentDetails({ setKey, segment, name, chips, onClose }: DetailProps & { chips: string[]; onClose: () => void }) {
  const set = useSetValues(setKey, segment.key);
  // Read once for the opened row: the Who and Words bands both use it.
  const read = useWorkPassages(segment.values.workId);
  const passages = read?.passages ?? null;
  return (
    <section aria-label={`Details of ${name}`} className="flex flex-col gap-2 border-t border-line px-3 py-2 @split:max-h-[calc(100dvh-14rem)] @split:overflow-y-auto [--line-label:6.25rem]">
      <RowChips name={name} chips={chips} all />
      <Band label="What">
        <WhatItIs setKey={setKey} segment={segment} name={name} />
      </Band>
      <Band label="How">
        <HowItWasPlayed setKey={setKey} segment={segment} name={name} />
      </Band>
      <Band label="Who">
        <SpokenBy setKey={setKey} segment={segment} name={name} />
        <SegmentWho setKey={setKey} segment={segment} name={name} passages={passages} />
      </Band>
      <Band label="Words & notes">
        {/* HSA-372: what was sung: the variants used, the passages covered and the renditions. */}
        <SegmentWords setKey={setKey} segment={segment} name={name} passages={passages} motifs={read?.motifs ?? []} />
        <TheWords setKey={setKey} segment={segment} name={name} />
        <section aria-label={`Notes, mentions and changes of ${name}`} className="flex flex-col gap-3">
          <h4 className="text-small font-semibold">Notes, mentions and changes</h4>
          <ShowPanel recordKey={segment.key} name={name} changesLabel="Changes to this row" />
        </section>
      </Band>
      {/* The record footer, at the foot of the opened row; Close is on its line. */}
      <RecordFooter name={name} value={segment.values} onChange={set}>
        <button type="button" className={`${BUTTON} ml-auto`} onClick={onClose}>
          Close the details of {name}
        </button>
      </RecordFooter>
    </section>
  );
}
