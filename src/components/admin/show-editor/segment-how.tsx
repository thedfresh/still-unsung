"use client";

import { useId } from "react";
import { ChipSelect, ToggleChip } from "@/components/admin/ui/chips";
import { HowSure } from "@/components/admin/ui/fact-line";
import { CHOICE_CHIP_CLASS, COMPACT_INPUT_CLASS } from "@/components/admin/ui/styles";
import { setDelivery } from "@/lib/shows/draft-details";
import { isTalk } from "@/lib/shows/edit-edits";
import { PANEL_GROUP_IDS, sungByWords } from "@/lib/shows/segment-panel";
import { Cite } from "./cite";
import { useEditor } from "./editor-context";
import { deliveryChoices, EXTENT } from "./segment-fields";
import { SpokenBy, useSetValues, type DetailProps } from "./segment-played";
import { TheWork, WordsSources } from "./segment-what";
import { SegmentWho } from "./segment-who";
import type { EditPassage } from "@/lib/shows/edit-types";

/** The portion note: its label, then a box that fills the rest of the line. */
function PortionNote({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <span className="flex min-w-0 flex-1 basis-80 flex-wrap items-center gap-2">
      <label htmlFor={id} className="text-small font-semibold text-body">
        Portion note (for example, last verse only)
      </label>
      <input id={id} value={value} onChange={(e) => onChange(e.target.value)} className={`${COMPACT_INPUT_CLASS} w-0 min-w-24 flex-1`} />
    </span>
  );
}

/**
 * The chips of "How it was played" (HSA-534), on one line that wraps: the extent, the cuts and the
 * gaps, the segue, and "Sung by …", which opens who played and sang. Each fact's cite mark follows it.
 */
function PlayedChips({ setKey, segment, name, whoOpen, onWho, whoId }: DetailProps & { whoOpen: boolean; onWho: () => void; whoId: string }) {
  const { pending, hunter } = useEditor();
  const values = segment.values;
  const set = useSetValues(setKey, segment.key);
  return (
    <div role="group" aria-label={`How much of ${name} was played, and who sang`} className="flex min-w-0 flex-wrap items-center gap-2">
      {isTalk(values, segment.newWork) ? null : (
        <span className="inline-flex items-center gap-1">
          <ChipSelect label={`Extent of ${name}`} options={EXTENT} value={values.extent} disabled={pending} onChange={(extent) => set({ extent })} />
          <Cite recordKey={segment.key} name={name} aspect="SEGMENT_EXTENT" />
        </span>
      )}
      <ToggleChip label="Cut at the start" on={values.cutAtStart} disabled={pending} onChange={(cutAtStart) => set({ cutAtStart })} />
      <ToggleChip label="Cut at the end" on={values.cutAtEnd} disabled={pending} onChange={(cutAtEnd) => set({ cutAtEnd })} />
      <ToggleChip label="Gaps" title="The recording has gaps" on={values.hasGaps} disabled={pending} onChange={(hasGaps) => set({ hasGaps })} />
      <Cite recordKey={segment.key} name={name} aspect="SEGMENT_CUT_MARKS" />
      <ToggleChip label="Runs into the next segment" on={values.joinsNext} disabled={pending} onChange={(joinsNext) => set({ joinsNext })} />
      <Cite recordKey={segment.key} name={name} aspect="SEGMENT_JOIN" />
      <button type="button" aria-expanded={whoOpen} aria-controls={whoId} className={CHOICE_CHIP_CLASS} onClick={onWho}>
        {sungByWords(segment, hunter?.label ?? "Robert Hunter")}
        <span aria-hidden="true">▾</span>
      </button>
    </div>
  );
}

interface Props extends DetailProps {
  passages: EditPassage[] | null;
  /** True while who played and sang is open under the chips. */
  whoOpen: boolean;
  onWho: () => void;
}

/**
 * "How it was played" (HSA-534): the chips, then the delivery and how sure it was played with the
 * portion note, then the work's facts (the work, where its words and tune come from, the tune
 * version). "Sung by …" opens who played and sang, and the speaker, at the card's foot.
 */
export function HowItWasPlayed({ setKey, segment, name, passages, whoOpen, onWho }: Props) {
  const { update, pending } = useEditor();
  const values = segment.values;
  const set = useSetValues(setKey, segment.key);
  // Who played and sang opens in place under the chips: a local id, not a drawer's.
  const whoId = useId();
  return (
    <section aria-label={`How ${name} was played`} className="flex min-w-0 flex-col gap-3">
      <PlayedChips setKey={setKey} segment={segment} name={name} whoOpen={whoOpen} onWho={onWho} whoId={whoId} />
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
        <ChipSelect label={`Delivery of ${name}`} options={deliveryChoices(segment.workDefaultDelivery)} value={values.delivery} disabled={pending} onChange={(v) => update((d) => setDelivery(d, setKey, segment.key, v))} />
        <HowSure fact="it was played" value={values.playedCertainty} onChange={(v) => set({ playedCertainty: v })} />
        <Cite recordKey={segment.key} name={name} aspect="SEGMENT_PLAYED" />
        {isTalk(values, segment.newWork) ? null : <PortionNote value={values.portionNote} onChange={(portionNote) => set({ portionNote })} />}
      </div>
      <TheWork setKey={setKey} segment={segment} name={name} />
      <WordsSources setKey={setKey} segment={segment} name={name} />
      {whoOpen ? (
        <section id={whoId} aria-labelledby={PANEL_GROUP_IDS.who} className="flex min-w-0 flex-col gap-2 border-t border-hairline pt-3">
          <h3 id={PANEL_GROUP_IDS.who} tabIndex={-1} className="text-small font-bold focus:outline-none">
            Who sang and played
          </h3>
          <SpokenBy setKey={setKey} segment={segment} name={name} />
          <SegmentWho setKey={setKey} segment={segment} name={name} passages={passages} />
        </section>
      ) : null}
    </section>
  );
}
