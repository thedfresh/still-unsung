"use client";

import { useState } from "react";
import { RecordPicker } from "@/components/admin/record-picker";
import { setDelivery, setWork } from "@/lib/shows/draft-details";
import type { EditChoice } from "@/lib/shows/edit-types";
import { rowState } from "@/lib/shows/setlist-row";
import { CERTAINTY, Choices } from "./choice-select";
import { Cite } from "./cite";
import { BUTTON, SECTION_CARD, useEditor } from "./editor-context";
import { DELIVERY } from "./segment-fields";
import { HowItWasPlayed, SpokenBy, TheWords, useSetValues, type DetailProps } from "./segment-played";
import { SegmentWho } from "./segment-who";
import { ShowPanel } from "./show-panel";
import { VersionChoices } from "./version-choices";

/** A catalogue picker for where the words or the tune come from, with how sure once one is picked. */
/** Where the words or tune come from; clearing it also clears its hidden "how sure". */
function SourceWork({ label, value, certainty, onPick, onCertainty }: { label: string; value: EditChoice | null; certainty: string; onPick: (work: EditChoice | null) => void; onCertainty: (v: string) => void }) {
  return (
    <div className="flex flex-col gap-2">
      <RecordPicker kind="work" label={label} value={value} emptyText="The work's own" onChange={(choice) => onPick(choice ? { id: choice.id, label: choice.label } : null)} />
      {value ? <Choices label={`How sure: ${label.toLowerCase()}`} options={CERTAINTY} value={certainty} onChange={onCertainty} /> : null}
    </div>
  );
}

/** The work, or talk with "it recites a work…": a talk row has no work until it recites one. */
function TheWork({ setKey, segment }: Omit<DetailProps, "name">) {
  const { update } = useEditor();
  const [reciting, setReciting] = useState(false);
  const values = segment.values;
  const set = useSetValues(setKey, segment.key);
  const state = rowState(segment);
  const pick = (choice: { id: number; label: string } | null) => update((d) => setWork(d, setKey, segment.key, choice ? { id: choice.id, label: choice.label } : null));
  if (state === "talk" && !reciting) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <p>Talk: no work.</p>
        <button type="button" className={BUTTON} onClick={() => setReciting(true)}>
          It recites a work…
        </button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      {state === "newWork" ? <p>New work to make: {segment.workLabel}</p> : null}
      <RecordPicker
        kind="work"
        label={state === "talk" ? "Work it recites" : "Work"}
        value={values.workId === null ? null : { id: values.workId, label: segment.workLabel ?? "" }}
        emptyText={values.delivery === "SPOKEN" ? "No work (talk)" : "No work (unknown song)"}
        onChange={pick}
      />
      {values.workId !== null || state === "newWork" ? <Choices label="How sure of the work" options={CERTAINTY} value={values.workCertainty} onChange={(v) => set({ workCertainty: v })} /> : null}
    </div>
  );
}

/** What it is: the delivery; the work, or unknown song, with how sure; where the words and tune come from; the versions. */
function WhatItIs({ setKey, segment, name }: DetailProps) {
  const { update } = useEditor();
  const values = segment.values;
  const set = useSetValues(setKey, segment.key);
  return (
    <section aria-label={`What ${name} is`} className={`${SECTION_CARD} flex flex-col gap-3`}>
      <h3 className="text-lg font-semibold">What it is</h3>
      <Choices label="Delivery" options={DELIVERY} value={values.delivery} onChange={(v) => update((d) => setDelivery(d, setKey, segment.key, v))} />
      <TheWork setKey={setKey} segment={segment} />
      <Cite recordKey={segment.key} name={name} aspect="SEGMENT_IDENTIFICATION" />
      <SourceWork label="Words from" value={values.wordsFrom} certainty={values.wordsFromCertainty} onPick={(work) => set(work ? { wordsFrom: work } : { wordsFrom: null, wordsFromCertainty: "CONFIRMED" })} onCertainty={(v) => set({ wordsFromCertainty: v })} />
      <SourceWork label="Tune from" value={values.tuneFrom} certainty={values.tuneFromCertainty} onPick={(work) => set(work ? { tuneFrom: work } : { tuneFrom: null, tuneFromCertainty: "CONFIRMED" })} onCertainty={(v) => set({ tuneFromCertainty: v })} />
      <VersionChoices segment={segment} onChange={set} />
      <Cite recordKey={segment.key} name={name} aspect="SEGMENT_VERSION" context="words from, tune from, versions" />
    </section>
  );
}

/**
 * The opened row (HSA-229): "Details" in the row's menu, or Enter on its number, opens it under
 * the row, and one row is open at a time. Its sections sit side by side. Every change goes into
 * the draft at once, so the row's chips follow it. The lineup and who sang come next; the record panel (notes, mentions, outside links
 * and recent changes) is last.
 */
export function SegmentDetails({ setKey, segment, name, onClose }: DetailProps & { onClose: () => void }) {
  return (
    <section aria-label={`Details of ${name}`} className="flex flex-col gap-3">
      <div className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">
        <WhatItIs setKey={setKey} segment={segment} name={name} />
        <SpokenBy setKey={setKey} segment={segment} name={name} />
        <HowItWasPlayed setKey={setKey} segment={segment} name={name} />
        <TheWords setKey={setKey} segment={segment} name={name} />
        <div className={SECTION_CARD}>
          <SegmentWho setKey={setKey} segment={segment} name={name} />
        </div>
        <section aria-label={`Notes, mentions and changes of ${name}`} className={`${SECTION_CARD} flex flex-col gap-3 lg:col-span-2 2xl:col-span-3`}>
          <h3 className="text-lg font-semibold">Notes, mentions and changes</h3>
          <ShowPanel recordKey={segment.key} name={name} />
        </section>
      </div>
      <button type="button" className={`${BUTTON} self-start`} onClick={onClose}>
        Close the details of {name}
      </button>
    </section>
  );
}
