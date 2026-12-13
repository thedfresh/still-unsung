"use client";

import { useId, useState, type DragEvent } from "react";
import { altMoveKeys } from "@/components/admin/ui/alt-move";
import { MarkWord } from "@/components/admin/drafts/marks";
import { EntryMenu } from "@/components/admin/record-panel/entry-menu";
import { RecordFooter } from "@/components/admin/record-panel/record-footer";
import { LyricRecordPanel } from "./lyric-record-panel";
import { IconAction } from "@/components/admin/ui/icon-action";
import { BUTTON_CLASS, COMPACT_CHOICE_CLASS, COMPACT_CHOICE_INPUT_CLASS, COMPACT_TEXTAREA_CLASS, HINT_CLASS } from "@/components/admin/ui/styles";
import { partWords } from "@/lib/data/wording/passages";
import { versionName, type PlaceDraft } from "@/lib/lyrics/draft";
import { addPassage, insertPlace, joinPlaces, linesOf, movePlace, movePlaceTo, otherPlacesOf, passageName, patchPlace, removePlace, splitPlace } from "@/lib/lyrics/draft-places";
import { AddButton, PassageSelect } from "./lyric-controls";
import type { VersionProps } from "./version-cite";

type PlaceProps = VersionProps & { place: PlaceDraft; number: number; count: number };

/** The place in plain words for a label: its passage and its position, "Chorus, part 3" (HSA-455). */
function partOf({ draft, place, number }: PlaceProps): string {
  const passage = draft.doc.passages.find((p) => p.key === place.passageKey && !p.removed);
  return partWords(number, passage ? passageName(passage, draft.relabels) : null);
}

/** The place's passage: a picker of the work's passages, each with where the version sings it. Picking an earlier one makes a repeat. */
function PassagePicker(props: PlaceProps) {
  const { draft, version, place, number } = props;
  const atPlaces = (key: string) =>
    version.places.flatMap((p, i) => (p.passageKey === key ? [i + 1] : [])).join(", ");
  const choices = draft.doc.passages
    .filter((p) => !p.removed)
    .map((p) => {
      const at = atPlaces(p.key);
      return { key: p.key, text: `${passageName(p, draft.relabels)}${at ? ` · at part ${at}` : ""}` };
    });
  return (
    <PassageSelect
      label={`Passage of part ${number}`}
      value={place.passageKey}
      choices={choices}
      withNew
      onPick={(passageKey) => draft.update((d) => patchPlace(d, version.key, place.key, { passageKey }))}
      onNew={() =>
        draft.update((d) => {
          const made = addPassage(d);
          return patchPlace(made.doc, version.key, place.key, { passageKey: made.key });
        })
      }
    />
  );
}

/** Split a place into two passages: choose the line the second part starts at, and, when the passage sits at other places, what happens there. */
function SplitForm({ props, onClose }: { props: PlaceProps; onClose: () => void }) {
  const { draft, version, place } = props;
  const lines = linesOf(place.wording);
  const [at, setAt] = useState(Math.max(1, Math.floor(lines.length / 2)));
  const [alsoOthers, setAlsoOthers] = useState(false);
  const others = otherPlacesOf(draft.doc, version.key, place.key);
  const name = `split-${place.key}`;
  const passage = draft.doc.passages.find((p) => p.key === place.passageKey);
  const part = partOf(props);
  if (lines.length < 2) {
    return (
      <section aria-label={`Split ${part}`} className="flex flex-col gap-2 rounded-card border-2 border-ink p-3">
        <p>A place splits between two lines. This place has one line.</p>
        <button type="button" className={`${BUTTON_CLASS.secondary} self-start`} onClick={onClose}>
          Close
        </button>
      </section>
    );
  }
  return (
    <section aria-label={`Split ${part}`} className="flex flex-col gap-2 rounded-card border-2 border-ink p-3">
      <p className="font-semibold">Split {part} into two passages</p>
      <p className={HINT_CLASS}>The first part keeps the passage. The second part becomes a new passage at a new place just below.</p>
      <fieldset className="flex flex-col gap-1">
        <legend className="text-small font-semibold">The second part starts at</legend>
        {lines.slice(1).map((line, i) => (
          <label key={i} className={COMPACT_CHOICE_CLASS}>
            <input type="radio" name={name} className={COMPACT_CHOICE_INPUT_CLASS} checked={at === i + 1} onChange={() => setAt(i + 1)} />
            Line {i + 2}: {line || "(empty line)"}
          </label>
        ))}
      </fieldset>
      {others.length > 0 && passage ? (
        <fieldset className="flex flex-col gap-1">
          <legend className="text-small font-semibold">
            {passageName(passage, draft.relabels)} is also at {others.length === 1 ? "another place" : `${others.length} other places`}
          </legend>
          <label className={COMPACT_CHOICE_CLASS}>
            <input type="radio" name={`${name}-others`} className={COMPACT_CHOICE_INPUT_CLASS} checked={!alsoOthers} onChange={() => setAlsoOthers(false)} />
            Keep it on the first part ({passageName(passage, draft.relabels)})
          </label>
          <label className={COMPACT_CHOICE_CLASS}>
            <input type="radio" name={`${name}-others`} className={COMPACT_CHOICE_INPUT_CLASS} checked={alsoOthers} onChange={() => setAlsoOthers(true)} />
            Split it too, at the same line
          </label>
        </fieldset>
      ) : null}
      <span className="flex gap-2">
        <button
          type="button"
          className={BUTTON_CLASS.primary}
          onClick={() => {
            draft.update((d) => splitPlace(d, version.key, place.key, at, alsoOthers));
            onClose();
          }}
        >
          Split {part}
        </button>
        <button type="button" className={BUTTON_CLASS.secondary} onClick={onClose}>
          Cancel
        </button>
      </span>
    </section>
  );
}

/** The drag data type of a place, so a drop of other text is left to the words box. */
const PLACE_DRAG_TYPE = "application/x-lyric-place";

/** One place: its number, passage, words, "starts a printed stanza", × and the shared entry ⋯. Alt ↑ and Alt ↓ move it. */
function PlaceRow(props: PlaceProps & { onDrop: (key: string) => void }) {
  const { draft, data, version, place, number, count, marks, locked, onDrop } = props;
  const [splitting, setSplitting] = useState(false);
  const wordsId = useId();
  const part = partOf(props);
  const name = `${part} of ${versionName(version)}`;
  const move = (step: -1 | 1) => draft.update((d) => movePlace(d, version.key, place.key, step));
  const onKey = altMoveKeys(move, locked);
  const actions = [
    { label: "Insert a place below", onSelect: () => draft.update((d) => insertPlace(d, version.key, place.key).doc) },
    ...(number > 1 ? [{ label: "Move up (Alt ↑)", onSelect: () => move(-1) }] : []),
    ...(number < count ? [{ label: "Move down (Alt ↓)", onSelect: () => move(1) }] : []),
    { label: "Split into two passages…", onSelect: () => setSplitting(true) },
    ...(number < count ? [{ label: "Join with the next place", onSelect: () => draft.update((d) => joinPlaces(d, version.key, place.key, data.passages)) }] : []),
  ];
  const stored = place.id !== null && draft.doc.panels[place.key];
  return (
    <li
      className="group/row flex flex-wrap items-start gap-2 border-b border-line py-2"
      data-place={number}
      onKeyDown={onKey}
      onDragOver={(e: DragEvent) => {
        if (!locked && e.dataTransfer.types.includes(PLACE_DRAG_TYPE)) e.preventDefault();
      }}
      onDrop={(e: DragEvent) => {
        // Only a dragged place is handled; text dropped into the words box keeps its own drop.
        if (locked || !e.dataTransfer.types.includes(PLACE_DRAG_TYPE)) return;
        e.preventDefault();
        onDrop(e.dataTransfer.getData(PLACE_DRAG_TYPE));
      }}
    >
      <span
        draggable={!locked}
        onDragStart={(e: DragEvent) => e.dataTransfer.setData(PLACE_DRAG_TYPE, place.key)}
        className="w-8 cursor-grab text-right text-small text-muted"
        title={`Drag to move ${part}, or use Alt ↑ and Alt ↓`}
      >
        {number}
      </span>
      <PassagePicker {...props} />
      <span className="flex min-w-48 flex-1 flex-col">
        <label htmlFor={wordsId} className="sr-only">
          Words of {name}
        </label>
        <textarea id={wordsId} rows={Math.max(2, linesOf(place.wording).length)} value={place.wording} className={COMPACT_TEXTAREA_CLASS} onChange={(e) => draft.update((d) => patchPlace(d, version.key, place.key, { wording: e.target.value }))} />
      </span>
      <label className={COMPACT_CHOICE_CLASS}>
        <input type="checkbox" className={COMPACT_CHOICE_INPUT_CLASS} checked={place.startsStanza} onChange={(e) => draft.update((d) => patchPlace(d, version.key, place.key, { startsStanza: e.target.checked }))} />
        Starts a printed stanza
      </label>
      <MarkWord kind={marks.get(place.key)} />
      <IconAction icon="remove" words={`Remove ${part}`} disabled={locked} onClick={() => draft.update((d) => removePlace(d, version.key, place.key))} />
      <EntryMenu
        name={name}
        disabled={locked}
        actions={actions}
        panel={
          stored
            ? (
                <>
                  <LyricRecordPanel data={data} draft={draft} recordKey={place.key} name={name} changesHeading="Changes to this place" marks={marks} locked={locked} />
                  <RecordFooter name={name} value={place} pending={locked} onChange={(patch) => draft.update((d) => patchPlace(d, version.key, place.key, patch))} />
                </>
              )
            : null
        }
      />
      {splitting ? (
        <div className="basis-full">
          <SplitForm props={props} onClose={() => setSplitting(false)} />
        </div>
      ) : null}
    </li>
  );
}

/**
 * The places of the opened version (HSA-370), in the sung order: every place with its words in
 * full. A repeat is a place that picks an earlier passage; its words stay its own. Every change
 * goes into the page's draft.
 */
export function VersionPlaces(props: VersionProps) {
  const { draft, version, locked } = props;
  const count = version.places.length;
  return (
    <div className="flex flex-col gap-1">
      {count === 0 ? <p className={HINT_CLASS}>No places yet.</p> : null}
      <ol aria-label={`Places of ${versionName(version)}`} className="flex flex-col">
        {version.places.map((place, i) => (
          <PlaceRow key={place.key} {...props} place={place} number={i + 1} count={count} onDrop={(key) => draft.update((d) => movePlaceTo(d, version.key, key, i))} />
        ))}
      </ol>
      <AddButton
        label="+ Add a place"
        locked={locked}
        hint="Picking a passage that is already listed is how a place repeats it."
        onClick={() => draft.update((d) => insertPlace(d, version.key, version.places.at(-1)?.key ?? null).doc)}
      />
    </div>
  );
}
