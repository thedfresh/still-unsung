"use client";

import { useId, useState } from "react";
import { ListButton } from "@/components/admin/record-editor/controls";
import { RecordFooter } from "@/components/admin/record-panel/record-footer";
import { ListRow, RowList } from "@/components/admin/ui/list-row";
import { rowChanges } from "@/lib/order/row-changes";
import { LyricRecordPanel } from "./lyric-record-panel";
import { BUTTON_CLASS, COMPACT_CHOICE_CLASS, COMPACT_CHOICE_INPUT_CLASS, COMPACT_TEXTAREA_CLASS, HINT_CLASS } from "@/components/admin/ui/styles";
import { Card } from "@/components/admin/ui/record-shell";
import { firstLineWords } from "@/lib/data/wording/lyric-page";
import { partTitleWords, partWords } from "@/lib/data/wording/passages";
import { countNote } from "@/lib/data/wording/record-groups";
import { versionName, type PlaceDraft } from "@/lib/lyrics/draft";
import { addPassage, insertPlace, joinPlaces, linesOf, movePlaceTo, otherPlacesOf, passageName, patchPassage, patchPlace, removePlace, splitPlace } from "@/lib/lyrics/draft-places";
import { PassagePick } from "./lyric-controls";
import type { VersionProps } from "./version-cite";

type PlaceProps = VersionProps & { place: PlaceDraft; number: number; count: number };

/** The name of the passage sung at a place; null while it has none. */
function partPassage({ draft, place }: Pick<PlaceProps, "draft" | "place">): string | null {
  const passage = draft.doc.passages.find((p) => p.key === place.passageKey && !p.removed);
  return passage ? passageName(passage, draft.relabels) : null;
}

/** The place in plain words for a label: its passage and its position, "Chorus, part 3" (HSA-455). */
const partOf = (props: PlaceProps): string => partWords(props.number, partPassage(props));

/** The place's passage: a picker of the work's passages, each with where the version sings it. Picking an earlier one makes a repeat. */
function PassagePicker(props: PlaceProps) {
  const { draft, version, place, number } = props;
  const atPlaces = (key: string) =>
    version.places.flatMap((p, i) => (p.passageKey === key ? [i + 1] : [])).join(", ");
  const choices = draft.doc.passages
    .filter((p) => !p.removed)
    .map((p) => {
      const at = atPlaces(p.key);
      return { key: p.key, label: passageName(p, draft.relabels), detail: at ? `at part ${at}` : undefined };
    });
  return (
    <PassagePick
      label={`Passage of part ${number}`}
      value={place.passageKey}
      choices={choices}
      onPick={(passageKey) => draft.update((d) => patchPlace(d, version.key, place.key, { passageKey }))}
      onNew={(typed) =>
        draft.update((d) => {
          const made = addPassage(d);
          const named = typed === "" ? made.doc : patchPassage(made.doc, made.key, { label: typed });
          return patchPlace(named, version.key, place.key, { passageKey: made.key });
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

/**
 * One passage of the selected version, in the list card (HSA-540), on the one row pattern
 * (HSA-512): the passage sung there and the first line of its words. Its fields open in place:
 * the passage picker. Its ⋯ holds Insert, Split, Join, its notes, mentions and changes, and
 * Delete. The handle, ↑ ↓ and Alt ↑ and Alt ↓ move it. Its words are in the panel's Words card.
 */
function PlaceRow(props: PlaceProps) {
  const { draft, data, version, place, number, count, marks, locked } = props;
  const [splitting, setSplitting] = useState(false);
  const part = partOf(props);
  const name = `${part} of ${versionName(version)}`;
  const actions = [
    { label: "Insert a part below", onSelect: () => draft.update((d) => insertPlace(d, version.key, place.key).doc) },
    { label: "Split into two passages…", onSelect: () => setSplitting(true) },
    ...(number < count ? [{ label: "Join with the next part", onSelect: () => draft.update((d) => joinPlaces(d, version.key, place.key, data.passages)) }] : []),
  ];
  const stored = place.id !== null && draft.doc.panels[place.key];
  return (
    <ListRow
      rowKey={place.key}
      name={name}
      index={number - 1}
      count={count}
      disabled={locked}
      lineSummary
      summary={`${number}. ${partPassage(props) ?? "No passage yet"} · ${firstLineWords(place.wording)}`}
      details={<PassagePicker {...props} />}
      after={splitting ? <SplitForm props={props} onClose={() => setSplitting(false)} /> : undefined}
      onMove={locked ? undefined : (to) => draft.update((d) => movePlaceTo(d, version.key, place.key, to))}
      actions={actions}
      onDelete={() => draft.update((d) => removePlace(d, version.key, place.key))}
      panel={
        stored ? (
          <>
            <LyricRecordPanel data={data} draft={draft} recordKey={place.key} name={name} changesHeading="Changes to this place" marks={marks} locked={locked} />
            <RecordFooter name={name} value={place} pending={locked} onChange={(patch) => draft.update((d) => patchPlace(d, version.key, place.key, patch))} />
          </>
        ) : null
      }
    />
  );
}

/** From this many passages, the Words card folds each passage's box to one line that opens it (HSA-541). */
export const FOLD_WORDS_FROM = 40;

/**
 * One place's words in the panel's Words card: the words and "starts a printed stanza", under the
 * place's name. Folded (a version of 40 passages or more), it is one line with the first words; a
 * tap opens the box in place.
 */
function PlaceWords({ folded = false, ...props }: PlaceProps & { folded?: boolean }) {
  const { draft, version, place } = props;
  const wordsId = useId();
  const [open, setOpen] = useState(false);
  if (folded && !open) {
    return (
      <button type="button" data-place-words={place.key} aria-expanded="false" className="flex min-h-10 min-w-0 items-center gap-2 rounded-control px-1 text-left text-small hover:bg-panel" onClick={() => setOpen(true)}>
        <span className="shrink-0 font-semibold">{partTitleWords(props.number, partPassage(props))}</span>
        <span className="min-w-0 truncate text-ground-muted">{firstLineWords(place.wording)}</span>
        <span className="sr-only">: open the words of {partOf(props)}</span>
      </button>
    );
  }
  return (
    <div data-place-words={place.key} className="flex min-w-0 flex-col gap-1">
      <label htmlFor={wordsId} className="text-small font-semibold">
        {partTitleWords(props.number, partPassage(props))}
      </label>
      <textarea id={wordsId} aria-label={`Words of ${partOf(props)} of ${versionName(version)}`} rows={Math.max(2, linesOf(place.wording).length)} value={place.wording} className={COMPACT_TEXTAREA_CLASS} onChange={(e) => draft.update((d) => patchPlace(d, version.key, place.key, { wording: e.target.value }))} />
      <label className={COMPACT_CHOICE_CLASS}>
        <input type="checkbox" className={COMPACT_CHOICE_INPUT_CLASS} checked={place.startsStanza} onChange={(e) => draft.update((d) => patchPlace(d, version.key, place.key, { startsStanza: e.target.checked }))} />
        Starts a printed stanza
      </label>
    </div>
  );
}

/**
 * The words of the selected version's passages (HSA-540), a teal card of the panel: each place's
 * words in the sung order. A repeat keeps its own words. The order changes in the list card.
 */
export function VersionWords(props: VersionProps) {
  const { version } = props;
  const count = version.places.length;
  // A long version (a suite, a long poem) folds each box to a line, so the card stays short to scan (HSA-541).
  const folded = count >= FOLD_WORDS_FROM;
  return (
    <Card id="version-words" title="Words" kind="words" wide note={countNote(count, "passage")}>
      {count === 0 ? <p className={HINT_CLASS}>No passages in this version yet. Add one in the list.</p> : null}
      {folded ? <p className={HINT_CLASS}>Each passage is one line here: open one to edit its words.</p> : null}
      {version.places.map((place, i) => (
        <PlaceWords key={place.key} {...props} place={place} number={i + 1} count={count} folded={folded} />
      ))}
    </Card>
  );
}

/**
 * The passages of the selected version (HSA-370, HSA-540), in the sung order, under its row in the
 * list card. A repeat is a place that picks an earlier passage; its words stay its own. Every
 * change goes into the page's draft.
 */
export function VersionPlaces(props: VersionProps) {
  const { draft, version, locked } = props;
  const count = version.places.length;
  // The save renumbers every place after a move, so a place's mark says "changed" for each one. The
  // list compares with the version as the draft read it instead: only the place that moved is green.
  const saved = draft.base.versions.find((v) => v.key === version.key)?.places ?? [];
  return (
    <div className="flex min-w-0 flex-col gap-1 py-1 pl-3">
      {count === 0 ? <p className={HINT_CLASS}>No passages yet.</p> : null}
      <RowList label={`Passages of ${versionName(version)}`} changes={(moved) => rowChanges(saved, version.places, moved)} onReorder={locked ? undefined : (from, to) => draft.update((d) => movePlaceTo(d, version.key, version.places[from].key, to))}>
        {version.places.map((place, i) => (
          <PlaceRow key={place.key} {...props} place={place} number={i + 1} count={count} />
        ))}
      </RowList>
      <ListButton
        label="Add a part"
        disabled={locked}
        hint="Pick a passage already listed to repeat it."
        onClick={() => draft.update((d) => insertPlace(d, version.key, version.places.at(-1)?.key ?? null).doc)}
      />
    </div>
  );
}
