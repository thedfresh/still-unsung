"use client";

import { useId } from "react";
import { FirstKnownPicker, OriginPicker } from "@/components/admin/lyrics-editor/version-facts";
import { ListButton } from "@/components/admin/record-editor/controls";
import { ChoicePicker } from "@/components/admin/ui/choice-picker";
import { Line, LineHint, Segmented } from "@/components/admin/ui/compact";
import { ListRow, RowList } from "@/components/admin/ui/list-row";
import { useSettledWords } from "@/components/admin/ui/settled-words";
import { COMPACT_INPUT_CLASS, COMPACT_TEXTAREA_CLASS, HINT_CLASS, TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import { PASSAGE_CHANGE_OPTIONS } from "@/lib/data/wording/passages";
import { addRendition, lyricsOf, patchRendition, removeRendition, storedPassage, whichTimes, type DraftRendition, type LyricPassage, type RenditionFields } from "@/lib/shows/draft-lyrics";
import { renditionWords } from "@/lib/shows/draft-panels";
import { itemNames } from "@/lib/data/labels/item-label";
import type { DraftSegment } from "@/lib/shows/draft";
import type { EditPassage } from "@/lib/shows/edit-types";
import { Cite } from "./cite";
import { useEditor } from "./editor-context";
import { useShowEntryPanel } from "./entry-menu";

type RenditionProps = { segment: DraftSegment; rendition: DraftRendition; passages: EditPassage[] | null; name: string };

/** The passage of a rendition, and which time when the passage comes more than once in the passages covered. */
function PassageAndTime({ segment, rendition, passages, set }: RenditionProps & { set: (patch: Partial<RenditionFields>) => void }) {
  const choices: LyricPassage[] = [...(passages ?? []).map(storedPassage), ...lyricsOf(segment).newPassages.map((p) => ({ ref: p.key, label: p.label }))];
  if (rendition.passage && !choices.some((p) => p.ref === rendition.passage!.ref)) choices.push(rendition.passage);
  const times = whichTimes(segment, rendition.passage);
  return (
    <div className="flex min-w-0 flex-col gap-1">
      {/* No "+ New": a new passage is made in "Passages covered", then picked here. */}
      <ChoicePicker label="Passage" word="passage" value={rendition.passage?.ref ?? null} choices={choices.map((p) => ({ key: p.ref, label: p.label }))} emptyText="Not set" onPick={(key) => set({ passage: choices.find((p) => p.ref === key) ?? null })} />
      {times.length > 0 ? (
        // No "+ New": the times are the places the passage comes in the passages covered.
        <ChoicePicker label="Which time" word="time" value={rendition.entryKey ?? null} choices={times.map((time) => ({ key: time.key, label: time.label }))} emptyText="Not set" onPick={(key) => set({ entryKey: key })} />
      ) : null}
    </div>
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
function RenditionRow({ segment, rendition, name, number, count, passages }: RenditionProps & { number: number; count: number }) {
  const id = useId();
  const { update, pending, marks } = useEditor();
  const panel = useShowEntryPanel(rendition, name, "Changes to this rendition");
  const mark = marks.get(rendition.key) ?? (rendition.removed ? "removed" : undefined);
  const blank = rendition.description.trim() === "";
  if (rendition.removed) {
    return (
      <ListRow rowKey={rendition.key} name={name} index={number - 1} count={count} change={mark}>
        <span className="flex min-h-8 flex-wrap items-center gap-2">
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
      change={mark}
      details={<RenditionDetails segment={segment} rendition={rendition} passages={passages} name={name} />}
      panel={panel}
      onDelete={() => update((d) => removeRendition(d, segment.key, rendition.key))}
    >
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
        <label htmlFor={`${id}-description`} className="sr-only">
          Description of {name} (needed)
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
        {blank ? <LineHint id={`${id}-needed`}>A rendition needs a description.</LineHint> : null}
      </span>
    </ListRow>
  );
}

/**
 * "This show only": the renditions, changes in this performance only (HSA-372, HSA-534). A description is needed, and is
 * enough; the passage, how and the words as sung can follow from the tape.
 */
export function Renditions({ segment, name, passages }: { segment: DraftSegment; name: string; passages: EditPassage[] | null }) {
  const { update, pending } = useEditor();
  const renditions = lyricsOf(segment).renditions;
  // Each rendition by its description as it was when the row showed (HSA-541); one with none yet is
  // "the new rendition on …" (HSA-538). The label holds still while the description is typed.
  const described = useSettledWords(renditions, (r) => r.description);
  const names = itemNames(renditions, (r) => (described(r).trim() === "" ? "" : renditionWords({ ...r, description: described(r) }, name)), `rendition on ${name}`);
  return (
    <section aria-label={`Renditions on ${name}`} className="flex flex-col gap-1">
      <h4 className="text-small font-semibold text-kind-words">This show only</h4>
      <RowList label={`Renditions on ${name}`}>
        {renditions.map((rendition, i) => (
          <RenditionRow key={rendition.key} segment={segment} rendition={rendition} name={names[i]} number={i + 1} count={renditions.length} passages={passages} />
        ))}
      </RowList>
      <ListButton label="Add a rendition" disabled={pending} hint="A description is enough. The rest can wait for the tape." onClick={() => update((d) => addRendition(d, segment.key))} />
      <p className={HINT_CLASS}>A word change is a variant from the first show where it is heard: declare it, then tick it. A rendition is for what cannot be a variant.</p>
    </section>
  );
}
