"use client";

import { useId, useState, type ReactNode } from "react";
import { RecordPicker } from "@/components/admin/record-picker";
import { RecordLink } from "@/components/admin/ui/components";
import { HINT_CLASS } from "@/components/admin/ui/styles";
import { adminHref } from "@/lib/record-links";
import { setWork } from "@/lib/shows/draft-details";
import type { EditChoice } from "@/lib/shows/edit-types";
import { lyricsLine, rowState } from "@/lib/shows/setlist-row";
import { CERTAINTY, Choices } from "./choice-select";
import { Cite } from "./cite";
import { BUTTON, useEditor } from "./editor-context";
import { RowChips } from "./row-chips";
import { HowItWasPlayed, SpokenBy, TheWords, useSetValues, type DetailProps } from "./segment-played";
import { SegmentWho } from "./segment-who";
import { ShowPanel } from "./show-panel";
import { VersionChoices } from "./version-choices";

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

/** What it is: the work, or unknown song, with how sure; its page; where the words and tune come from; the versions. */
function WhatItIs({ setKey, segment, name }: DetailProps) {
  const values = segment.values;
  const set = useSetValues(setKey, segment.key);
  return (
    <section aria-label={`What ${name} is`} className="flex flex-col gap-3">
      <TheWork setKey={setKey} segment={segment} />
      {values.workId !== null && segment.workLabel ? (
        <RecordLink href={adminHref("Work", values.workId)}>
          Work page<span className="sr-only">: {segment.workLabel}</span>
        </RecordLink>
      ) : null}
      <Cite recordKey={segment.key} name={name} aspect="SEGMENT_IDENTIFICATION" />
      <SourceWork label="Words from" value={values.wordsFrom} certainty={values.wordsFromCertainty} onPick={(work) => set(work ? { wordsFrom: work } : { wordsFrom: null, wordsFromCertainty: "CONFIRMED" })} onCertainty={(v) => set({ wordsFromCertainty: v })} />
      <SourceWork label="Tune from" value={values.tuneFrom} certainty={values.tuneFromCertainty} onPick={(work) => set(work ? { tuneFrom: work } : { tuneFrom: null, tuneFromCertainty: "CONFIRMED" })} onCertainty={(v) => set({ tuneFromCertainty: v })} />
      <VersionChoices segment={segment} onChange={set} />
      <Cite recordKey={segment.key} name={name} aspect="SEGMENT_VERSION" context="words from, tune from, versions" />
    </section>
  );
}

/** One band of the opened row: a small label on the left, its controls on the right. */
function Band({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="grid gap-2 border-t border-line pt-3 md:grid-cols-[6rem_minmax(0,1fr)] md:gap-4">
      <h3 id={id} className="text-small font-semibold uppercase tracking-wide text-muted">
        {label}
      </h3>
      <div className="flex min-w-0 flex-col gap-4">{children}</div>
    </div>
  );
}

/**
 * The opened row (HSA-229, HSA-349): the chevron, "Details" in the row's menu, or Enter on the
 * chevron opens it under the row's line, at the full width of the setlist, and one row is open at
 * a time. Four bands: What, How, Who, and Words & notes. Every change goes into the draft at
 * once, so the row's chips, listed at the top, follow it. On a wide screen the details are never
 * taller than the setlist column: they scroll in their own box, and the row's line stays above
 * them. Nothing slides under the line, so a control that takes the focus is never hidden.
 */
export function SegmentDetails({ setKey, segment, name, chips, onClose }: DetailProps & { chips: string[]; onClose: () => void }) {
  const lyrics = lyricsLine(segment.facts?.lyrics);
  return (
    <section aria-label={`Details of ${name}`} className="flex flex-col gap-3 border-t border-line p-3 xl:max-h-[calc(100dvh-14rem)] xl:overflow-y-auto">
      <RowChips name={name} chips={chips} all />
      <Band label="What">
        <WhatItIs setKey={setKey} segment={segment} name={name} />
      </Band>
      <Band label="How">
        <HowItWasPlayed setKey={setKey} segment={segment} name={name} />
      </Band>
      <Band label="Who">
        <SpokenBy setKey={setKey} segment={segment} name={name} />
        <SegmentWho setKey={setKey} segment={segment} name={name} />
      </Band>
      <Band label="Words & notes">
        {/* The "Lyrics ›" link comes with the lyrics screen. Until then the line stands alone. */}
        {lyrics ? <p className={HINT_CLASS}>{lyrics}</p> : null}
        <TheWords setKey={setKey} segment={segment} name={name} />
        <section aria-label={`Notes, mentions and changes of ${name}`} className="flex flex-col gap-3">
          <h4 className="font-semibold">Notes, mentions and changes</h4>
          <ShowPanel recordKey={segment.key} name={name} />
        </section>
      </Band>
      <button type="button" className={`${BUTTON} self-start`} onClick={onClose}>
        Close the details of {name}
      </button>
    </section>
  );
}
