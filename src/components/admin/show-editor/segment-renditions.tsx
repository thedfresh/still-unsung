"use client";

import { useId } from "react";
import { FirstKnownPicker, OriginPicker } from "@/components/admin/lyrics-editor/version-facts";
import { ListButton } from "@/components/admin/record-editor/controls";
import { Line, LineHint, Segmented } from "@/components/admin/ui/compact";
import { ListRow, RowList } from "@/components/admin/ui/list-row";
import { COMPACT_INPUT_CLASS, COMPACT_TEXTAREA_CLASS, HINT_CLASS, TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import { PASSAGE_CHANGE_OPTIONS } from "@/lib/data/wording/passages";
import { addRendition, lyricsOf, patchRendition, removeRendition, storedPassage, whichTimes, type DraftRendition, type LyricPassage, type RenditionFields } from "@/lib/shows/draft-lyrics";
import { renditionWords } from "@/lib/shows/draft-panels";
import type { DraftSegment } from "@/lib/shows/draft";
import type { EditPassage } from "@/lib/shows/edit-types";
import { Cite } from "./cite";
import { markClass, MarkWord, useEditor } from "./editor-context";
import { useShowEntryPanel } from "./entry-menu";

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

/**
 * One rendition on the one row pattern (HSA-512): its description (needed) in the line; "Details"
 * open the passage, how and the words as sung. The ⋯ opens its notes, mentions and changes, and
 * deletes it.
 */
function RenditionRow({ segment, rendition, number, count, passages, where }: Omit<RenditionProps, "name"> & { number: number; count: number; where: string }) {
  const id = useId();
  const { update, pending, marks } = useEditor();
  const name = renditionWords(rendition, where);
  const panel = useShowEntryPanel(rendition, name, "Changes to this rendition");
  const mark = marks.get(rendition.key) ?? (rendition.removed ? "removed" : undefined);
  const blank = rendition.description.trim() === "";
  if (rendition.removed) {
    return (
      <ListRow rowKey={rendition.key} name={name} index={number - 1} count={count} className={markClass(mark)}>
        <span className="flex min-h-8 flex-wrap items-center gap-2">
          <MarkWord kind={mark} />
          <span className="line-through">{rendition.description}</span>
          <button type="button" disabled={pending} className={TEXT_BUTTON_CLASS} onClick={() => update((d) => removeRendition(d, segment.key, rendition.key, false))}>
            Keep the rendition {rendition.description.trim()}
          </button>
        </span>
      </ListRow>
    );
  }
  return (
    <ListRow
      rowKey={rendition.key}
      name={name}
      index={number - 1}
      count={count}
      disabled={pending}
      className={markClass(mark)}
      details={<RenditionDetails segment={segment} rendition={rendition} passages={passages} name={name} />}
      panel={panel}
      onDelete={() => update((d) => removeRendition(d, segment.key, rendition.key))}
    >
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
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
        {blank ? <LineHint id={`${id}-needed`}>A rendition needs a description.</LineHint> : null}
      </span>
    </ListRow>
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
      <RowList label={`Renditions on ${name}`}>
        {renditions.map((rendition, i) => (
          <RenditionRow key={rendition.key} segment={segment} rendition={rendition} number={i + 1} count={renditions.length} passages={passages} where={name} />
        ))}
      </RowList>
      <ListButton label="Add a rendition" disabled={pending} hint="A description is enough. The rest can wait for the tape." onClick={() => update((d) => addRendition(d, segment.key))} />
      <p className={HINT_CLASS}>A word change is a variant from the first show where it is heard: declare it, then tick it. A rendition is for what cannot be a variant.</p>
    </section>
  );
}
