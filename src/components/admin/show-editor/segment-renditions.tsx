"use client";

import { useId, useState } from "react";
import { FirstKnownPicker, OriginPicker } from "@/components/admin/lyrics-editor/version-facts";
import { Line, LineHint, Segmented } from "@/components/admin/ui/compact";
import { IconAction } from "@/components/admin/ui/icon-action";
import { COMPACT_INPUT_CLASS, COMPACT_TEXTAREA_CLASS, HINT_CLASS, TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import { PASSAGE_CHANGE_OPTIONS } from "@/lib/data/wording/passages";
import { addRendition, lyricsOf, patchRendition, removeRendition, storedPassage, whichTimes, type DraftRendition, type LyricPassage, type RenditionFields } from "@/lib/shows/draft-lyrics";
import { renditionWords } from "@/lib/shows/draft-panels";
import type { DraftSegment } from "@/lib/shows/draft";
import type { EditPassage } from "@/lib/shows/edit-types";
import { Cite } from "./cite";
import { markClass, MarkWord, useEditor } from "./editor-context";
import { EntryMenu } from "./entry-menu";

type RenditionProps = { segment: DraftSegment; rendition: DraftRendition; passages: EditPassage[] | null; name: string };

/** The passage of a rendition, and which time when the passage comes more than once in the passages covered. */
function PassageAndTime({ segment, rendition, passages, set }: RenditionProps & { set: (patch: Partial<RenditionFields>) => void }) {
  const id = useId();
  const choices: LyricPassage[] = [...(passages ?? []).map(storedPassage), ...lyricsOf(segment).newPassages.map((p) => ({ ref: p.key, label: p.label }))];
  if (rendition.passage && !choices.some((p) => p.ref === rendition.passage!.ref)) choices.push(rendition.passage);
  const times = whichTimes(segment, rendition.passage);
  return (
    <Line label="Passage" htmlFor={`${id}-passage`}>
      <select id={`${id}-passage`} value={rendition.passage?.ref ?? ""} className={`${COMPACT_INPUT_CLASS} w-40`} onChange={(e) => set({ passage: choices.find((p) => p.ref === e.target.value) ?? null })}>
        <option value="">not set</option>
        {choices.map((passage) => (
          <option key={passage.ref} value={passage.ref}>
            {passage.label}
          </option>
        ))}
      </select>
      {times.length > 0 ? (
        <>
          <label htmlFor={`${id}-time`} className="text-small font-semibold">
            Which time
          </label>
          <select id={`${id}-time`} value={rendition.entryKey ?? ""} className={`${COMPACT_INPUT_CLASS} w-32`} onChange={(e) => set({ entryKey: e.target.value || null })}>
            <option value="">not set</option>
            {times.map((time) => (
              <option key={time.key} value={time.key}>
                {time.label}
              </option>
            ))}
          </select>
        </>
      ) : null}
    </Line>
  );
}

/** The details of a rendition: passage, which time, how, words as sung, first known from and origin. Each is optional. A cite mark needs a stored rendition. */
function RenditionDetails(props: RenditionProps) {
  const { segment, rendition, name } = props;
  const id = useId();
  const { update } = useEditor();
  const set = (patch: Partial<RenditionFields>) => update((d) => patchRendition(d, segment.key, rendition.key, patch));
  const stored = rendition.id !== null;
  return (
    <div className="flex flex-col gap-1 pl-2">
      <PassageAndTime {...props} set={set} />
      <Segmented label="How" options={[["", "not set"], ...PASSAGE_CHANGE_OPTIONS]} value={rendition.change ?? ""} onChange={(v) => set({ change: v || null })} />
      <Line label="Words as sung (private)" htmlFor={`${id}-words`}>
        <textarea id={`${id}-words`} rows={2} value={rendition.wording} className={COMPACT_TEXTAREA_CLASS} onChange={(e) => set({ wording: e.target.value })} />
      </Line>
      <FirstKnownPicker value={rendition.firstKnownFrom} onChange={(firstKnownFrom) => set({ firstKnownFrom })} after={stored ? <Cite recordKey={rendition.key} name={name} aspect="RENDITION_FIRST_KNOWN_FROM" /> : null} />
      <OriginPicker value={rendition.origin} certainty={rendition.originCertainty} onChange={set} cite={stored ? <Cite recordKey={rendition.key} name={name} aspect="RENDITION_ORIGIN" /> : null} />
    </div>
  );
}

/** One rendition: its description (needed), "+ Passage and words as sung", ×, and the one ⋯ menu. */
function RenditionRow({ segment, rendition, number, passages, where }: Omit<RenditionProps, "name"> & { number: number; where: string }) {
  const id = useId();
  const { update, pending, marks } = useEditor();
  const hasDetails = rendition.passage !== null || rendition.change !== null || rendition.wording !== "" || rendition.firstKnownFrom !== null || rendition.origin !== null;
  const [open, setOpen] = useState(hasDetails);
  const name = renditionWords(rendition, where);
  const mark = marks.get(rendition.key) ?? (rendition.removed ? "removed" : undefined);
  const blank = rendition.description.trim() === "";
  if (rendition.removed) {
    return (
      <li className={`flex flex-wrap items-center gap-2 ${markClass(mark)}`}>
        <MarkWord kind={mark} />
        <span className="line-through">{rendition.description}</span>
        <button type="button" disabled={pending} className={TEXT_BUTTON_CLASS} onClick={() => update((d) => removeRendition(d, segment.key, rendition.key, false))}>
          Keep the rendition {rendition.description.trim()}
        </button>
      </li>
    );
  }
  return (
    <li className={`flex flex-col gap-1 border-b border-line py-1 ${markClass(mark)}`}>
      <span className="flex flex-wrap items-center gap-2">
        <label htmlFor={`${id}-description`} className="sr-only">
          Description of rendition {number} (needed)
        </label>
        <input
          id={`${id}-description`}
          value={rendition.description}
          placeholder="what changed, in a few words"
          disabled={pending}
          aria-required
          aria-invalid={blank || undefined}
          aria-describedby={blank ? `${id}-needed` : undefined}
          className={`${COMPACT_INPUT_CLASS} min-w-48 flex-1`}
          onChange={(e) => update((d) => patchRendition(d, segment.key, rendition.key, { description: e.target.value }))}
        />
        <MarkWord kind={mark} />
        {!open ? (
          <button type="button" className={TEXT_BUTTON_CLASS} onClick={() => setOpen(true)}>
            + Passage and words as sung
          </button>
        ) : null}
        <IconAction icon="remove" words={`Remove the rendition ${rendition.description.trim() || number}`} disabled={pending} onClick={() => update((d) => removeRendition(d, segment.key, rendition.key))} />
        <EntryMenu entry={rendition} name={name} changesLabel="Changes to this rendition" />
      </span>
      {blank ? <LineHint id={`${id}-needed`}>A rendition needs a description.</LineHint> : null}
      {open ? <RenditionDetails segment={segment} rendition={rendition} passages={passages} name={name} /> : null}
    </li>
  );
}

/**
 * "Renditions: changes in this performance only" (HSA-372). A description is needed, and is
 * enough; the passage, how and the words as sung can follow from the tape.
 */
export function Renditions({ segment, name, passages }: { segment: DraftSegment; name: string; passages: EditPassage[] | null }) {
  const { update, pending } = useEditor();
  const renditions = lyricsOf(segment).renditions;
  return (
    <section aria-label={`Renditions on ${name}`} className="flex flex-col gap-1">
      <h4 className="text-small font-semibold">Renditions: changes in this performance only</h4>
      {renditions.length > 0 ? (
        <ul className="flex flex-col">
          {renditions.map((rendition, i) => (
            <RenditionRow key={rendition.key} segment={segment} rendition={rendition} number={i + 1} passages={passages} where={name} />
          ))}
        </ul>
      ) : null}
      <span className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={pending} className={`${TEXT_BUTTON_CLASS} self-start`} onClick={() => update((d) => addRendition(d, segment.key))}>
          + Add a rendition
        </button>
        <span className={HINT_CLASS}>A description is enough. The rest can wait for the tape.</span>
      </span>
      <p className={HINT_CLASS}>A word change is a variant from the first show where it is heard: declare it, then tick it. A rendition is for what cannot be a variant.</p>
    </section>
  );
}
