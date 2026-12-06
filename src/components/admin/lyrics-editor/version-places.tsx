"use client";

import { useId, useState, type DragEvent, type KeyboardEvent } from "react";
import { MarkWord } from "@/components/admin/drafts/marks";
import { EntryMenu } from "@/components/admin/record-panel/entry-menu";
import { RecordFooter } from "@/components/admin/record-panel/record-footer";
import { LyricRecordPanel } from "./lyric-record-panel";
import { IconRemove } from "@/components/admin/ui/icon-remove";
import { BUTTON_CLASS, COMPACT_CHOICE_CLASS, COMPACT_CHOICE_INPUT_CLASS, COMPACT_INPUT_CLASS, COMPACT_TEXTAREA_CLASS, HINT_CLASS, TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import { versionName, type PlaceDraft } from "@/lib/lyrics/draft";
import { addPassage, insertPlace, joinPlaces, linesOf, movePlace, movePlaceTo, otherPlacesOf, passageName, patchPlace, removePlace, splitPlace } from "@/lib/lyrics/draft-places";
import type { VersionProps } from "./version-cite";

/** The value of the passage picker that makes a new passage. */
const NEW_PASSAGE = "new";

type PlaceProps = VersionProps & { place: PlaceDraft; number: number; count: number };

/** The place's passage: a picker of the work's passages, each with where the version sings it. Picking an earlier one makes a repeat. */
function PassagePicker({ draft, version, place, number }: PlaceProps) {
  const id = useId();
  const passages = draft.doc.passages.filter((p) => !p.removed);
  const atPlaces = (key: string) =>
    version.places.flatMap((p, i) => (p.passageKey === key ? [i + 1] : [])).join(", ");
  return (
    <>
      <label htmlFor={id} className="sr-only">
        Passage at place {number}
      </label>
      <select
        id={id}
        value={place.passageKey ?? ""}
        aria-invalid={place.passageKey === null || undefined}
        className={`${COMPACT_INPUT_CLASS} w-40`}
        onChange={(e) => {
          const value = e.target.value;
          if (value === NEW_PASSAGE) {
            draft.update((d) => {
              const made = addPassage(d);
              return patchPlace(made.doc, version.key, place.key, { passageKey: made.key });
            });
          } else draft.update((d) => patchPlace(d, version.key, place.key, { passageKey: value === "" ? null : value }));
        }}
      >
        <option value="">Pick a passage</option>
        {passages.map((p) => {
          const at = atPlaces(p.key);
          return (
            <option key={p.key} value={p.key}>
              {passageName(p, draft.relabels)}
              {at ? ` · at place ${at}` : ""}
            </option>
          );
        })}
        <option value={NEW_PASSAGE}>+ New passage</option>
      </select>
    </>
  );
}

/** Split a place into two passages: choose the line the second part starts at, and, when the passage sits at other places, what happens there. */
function SplitForm({ props, onClose }: { props: PlaceProps; onClose: () => void }) {
  const { draft, version, place, number } = props;
  const lines = linesOf(place.wording);
  const [at, setAt] = useState(Math.max(1, Math.floor(lines.length / 2)));
  const [alsoOthers, setAlsoOthers] = useState(false);
  const others = otherPlacesOf(draft.doc, version.key, place.key);
  const name = `split-${place.key}`;
  const passage = draft.doc.passages.find((p) => p.key === place.passageKey);
  if (lines.length < 2) {
    return (
      <section aria-label={`Split place ${number}`} className="flex flex-col gap-2 rounded-card border-2 border-ink p-3">
        <p>A place splits between two lines. Place {number} has one line.</p>
        <button type="button" className={`${BUTTON_CLASS.secondary} self-start`} onClick={onClose}>
          Close
        </button>
      </section>
    );
  }
  return (
    <section aria-label={`Split place ${number}`} className="flex flex-col gap-2 rounded-card border-2 border-ink p-3">
      <p className="font-semibold">Split place {number} into two passages</p>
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
          Split place {number}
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
  const name = `place ${number} of ${versionName(version)}`;
  const move = (step: -1 | 1) => draft.update((d) => movePlace(d, version.key, place.key, step));
  const onKey = (event: KeyboardEvent<HTMLLIElement>) => {
    if (locked || !event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
    event.preventDefault();
    move(event.key === "ArrowUp" ? -1 : 1);
  };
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
        title={`Drag to move place ${number}, or use Alt ↑ and Alt ↓`}
      >
        {number}
      </span>
      <PassagePicker {...props} />
      <span className="flex min-w-48 flex-1 flex-col">
        <label htmlFor={wordsId} className="sr-only">
          Words at place {number}
        </label>
        <textarea id={wordsId} rows={Math.max(2, linesOf(place.wording).length)} value={place.wording} className={COMPACT_TEXTAREA_CLASS} onChange={(e) => draft.update((d) => patchPlace(d, version.key, place.key, { wording: e.target.value }))} />
      </span>
      <label className={COMPACT_CHOICE_CLASS}>
        <input type="checkbox" className={COMPACT_CHOICE_INPUT_CLASS} checked={place.startsStanza} onChange={(e) => draft.update((d) => patchPlace(d, version.key, place.key, { startsStanza: e.target.checked }))} />
        Starts a printed stanza
      </label>
      <MarkWord kind={marks.get(place.key)} />
      <IconRemove words={`Remove place ${number}`} disabled={locked} onClick={() => draft.update((d) => removePlace(d, version.key, place.key))} />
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
      <span className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={locked} className={`${TEXT_BUTTON_CLASS} self-start`} onClick={() => draft.update((d) => insertPlace(d, version.key, version.places.at(-1)?.key ?? null).doc)}>
          + Add a place
        </button>
        <span className={HINT_CLASS}>Picking a passage that is already listed is how a place repeats it.</span>
      </span>
    </div>
  );
}
