"use client";

import { NEW_VARIANT_NOTE } from "@/lib/data/wording/joined";
import { useId, type DragEvent, type ReactNode } from "react";
import { KeptDraftLink } from "@/components/admin/drafts/kept-draft-link";
import { draftVariantsOf, joinedLyricsHref } from "@/lib/drafts/joined";
import { altMoveKeys } from "@/components/admin/ui/alt-move";
import { LineHint } from "@/components/admin/ui/compact";
import { IconAction } from "@/components/admin/ui/icon-action";
import { COMPACT_CHOICE_CLASS, COMPACT_CHOICE_INPUT_CLASS, COMPACT_INPUT_CLASS, HINT_CLASS, TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import type { LabelledRole } from "@/lib/lyrics/labels";
import { addEntry, addNewPassage, addOtherNewPassage, fillFromVersion, keepEntry, liveEntries, lyricsOf, moveEntry, moveEntryTo, leaveOut, nextPassageLabel, otherNewPassages, storedLabels, storedPassage, tickVariant, type DraftPortionEntry, type DraftTick, type LyricPassage } from "@/lib/shows/draft-lyrics";
import { entryWords } from "@/lib/shows/draft-panels";
import type { DraftSegment } from "@/lib/shows/draft";
import type { EditPassage, EditVersionLyrics, EditWorkPassages } from "@/lib/shows/edit-types";
import { markClass, MarkWord, useEditor } from "./editor-context";
import { EntryMenu } from "./entry-menu";
import type { DetailProps } from "./segment-played";
import { Renditions } from "./segment-renditions";
import { useVersionLyrics } from "./use-work-passages";

/** The roles a new passage can take from the row, each labelled by the next free number. */
const NEW_ROLES: readonly LabelledRole[] = ["VERSE", "CHORUS", "REFRAIN", "BRIDGE"];
const NEW_PREFIX = "new:";

/** The labels of the row's work's motifs, as the work's read gives them (HSA-394). */
type Motifs = EditWorkPassages["motifs"];

/** The drag data type of a passage covered, so a drop of other text is left alone. */
const ENTRY_DRAG_TYPE = "application/x-portion-entry";

/** The row's work as stored: only a stored work has a lyric page (HSA-373). A work this save makes has none yet. */
const storedWorkOf = (segment: DraftSegment): number | null => (segment.newWork ? null : segment.values.workId);

/**
 * A link that opens the row's work's lyric page in this show's draft (HSA-373), in the same tab.
 * The draft is kept on the server first, so the lyric page opens it.
 */
function LyricsLink({ segment, children, declare }: { segment: DraftSegment; children: ReactNode; declare?: { versionId: number | null } }) {
  const { doc, leave, pending } = useEditor();
  const workId = storedWorkOf(segment);
  if (workId === null) return null;
  return (
    <KeptDraftLink href={joinedLyricsHref(doc.showId, segment.key, workId, declare)} keep={leave} disabled={pending} className={TEXT_BUTTON_CLASS}>
      {children} <span aria-hidden="true">↗</span>
    </KeptDraftLink>
  );
}

/** A tick of a variant in the list: a stored one by its ID, or one declared in this draft by its `ref` (HSA-373). */
interface ListedVariant {
  id: number;
  label: string;
  ref?: string;
}

/** "Variants used, of <words version>": a tick for each variant of the row's words version (rule 28). */
function VariantsUsed({ segment, name, found }: { segment: DraftSegment; name: string; found: EditVersionLyrics | null }) {
  const { doc, update, pending, marks } = useEditor();
  const version = segment.values.wordsVersion;
  const ticks = lyricsOf(segment).ticks.filter((t) => !t.removed);
  // The stored variants of the words version, then those declared on its lyric page in this draft (HSA-373).
  const declared = draftVariantsOf(doc, storedWorkOf(segment), version?.id ?? null).map((v): ListedVariant => ({ id: 0, label: v.label, ref: v.ref }));
  const ofVersion: ListedVariant[] = [...(found?.variants ?? []), ...declared];
  const same = (tick: DraftTick, variant: ListedVariant) => (variant.ref ? tick.variantRef === variant.ref : !tick.variantRef && tick.variant.id === variant.id);
  // A ticked variant stays listed while the read runs, and a tick of another version stays until it is taken off.
  const listed = [...ofVersion, ...ticks.filter((t) => !ofVersion.some((v) => same(t, v))).map((t): ListedVariant => ({ ...t.variant, ref: t.variantRef }))];
  return (
    <section aria-label={`Variants used on ${name}`} className="flex flex-col gap-1">
      <h4 className="text-small font-semibold">{version ? `Variants used, of ${version.label}` : "Variants used"}</h4>
      {!version ? <p className={HINT_CLASS}>None can be picked: the row names no words version.</p> : null}
      {version && found && listed.length === 0 ? <p className={HINT_CLASS}>The words version has no variants yet.</p> : null}
      {listed.length > 0 ? (
        <ul className="flex flex-col">
          {listed.map((variant) => {
            const tick = ticks.find((t) => same(t, variant));
            const other = found !== null && !ofVersion.some((v) => (v.ref ? v.ref === variant.ref : !variant.ref && v.id === variant.id));
            const choice = { id: variant.id, label: variant.label };
            return (
              <li key={variant.ref ?? variant.id} className={`flex flex-wrap items-center gap-2 ${markClass(tick ? marks.get(tick.key) : undefined)}`}>
                <label className={COMPACT_CHOICE_CLASS}>
                  <input type="checkbox" className={COMPACT_CHOICE_INPUT_CLASS} disabled={pending} checked={!!tick} onChange={(e) => update((d) => tickVariant(d, segment.key, choice, e.target.checked, variant.ref))} />
                  {variant.label}
                </label>
                {variant.ref ? <span className={HINT_CLASS}>{NEW_VARIANT_NOTE}</span> : null}
                {tick ? <MarkWord kind={marks.get(tick.key)} /> : null}
                {other ? <span className={HINT_CLASS}>Not a variant of the words version: the save refuses it.</span> : null}
                {tick ? <IconAction icon="remove" words={`Untick the variant ${variant.label}`} disabled={pending} onClick={() => update((d) => tickVariant(d, segment.key, choice, false, variant.ref))} /> : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      {/* HSA-373: declaring a variant opens the work's lyric page in this show's draft. */}
      {version ? (
        <LyricsLink segment={segment} declare={{ versionId: version.id }}>
          + Declare a variant
        </LyricsLink>
      ) : null}
    </section>
  );
}

/** One passage covered: its number (drag it), its label, ×, and the shared entry ⋯ with Move up and Move down. Alt ↑ and Alt ↓ move it. */
function EntryRow({ segment, entry, label, number, count, where }: { segment: DraftSegment; entry: DraftPortionEntry; label: string; number: number; count: number; where: string }) {
  const { update, pending, marks } = useEditor();
  const name = entryWords({ passage: { ...entry.passage, label } }, where);
  const mark = marks.get(entry.key);
  const move = (step: -1 | 1) => update((d) => moveEntry(d, segment.key, entry.key, step));
  const onKey = altMoveKeys(move, pending);
  const actions = [...(number > 1 ? [{ label: "Move up (Alt ↑)", onSelect: () => move(-1) }] : []), ...(number < count ? [{ label: "Move down (Alt ↓)", onSelect: () => move(1) }] : [])];
  return (
    <li
      className={`flex flex-wrap items-center gap-2 border-b border-line py-1 ${markClass(mark)}`}
      data-entry={number}
      onKeyDown={onKey}
      onDragOver={(e: DragEvent) => {
        if (!pending && e.dataTransfer.types.includes(ENTRY_DRAG_TYPE)) e.preventDefault();
      }}
      onDrop={(e: DragEvent) => {
        if (pending || !e.dataTransfer.types.includes(ENTRY_DRAG_TYPE)) return;
        e.preventDefault();
        const key = e.dataTransfer.getData(ENTRY_DRAG_TYPE);
        update((d) => moveEntryTo(d, segment.key, key, number - 1));
      }}
    >
      <span draggable={!pending} onDragStart={(e: DragEvent) => e.dataTransfer.setData(ENTRY_DRAG_TYPE, entry.key)} className="w-8 cursor-grab text-right text-small text-muted" title={`Drag to move ${label}, or use Alt ↑ and Alt ↓`}>
        {number}
      </span>
      <span className="font-semibold">{entry.passage.label}</span>
      {entry.passage.ref.startsWith("p-") ? null : <span className={HINT_CLASS}>new passage, made in this save</span>}
      <MarkWord kind={mark} />
      <IconAction icon="remove" words={`Remove ${label} from the passages covered`} disabled={pending} onClick={() => update((d) => leaveOut(d, segment.key, entry.key))} />
      <EntryMenu entry={entry} name={name} actions={actions} />
    </li>
  );
}

/** The name of an entry's controls: its passage, with its number in the list when the passage comes more than once, so each name is unique. */
const entryLabel = (live: DraftPortionEntry[], entry: DraftPortionEntry, index: number) =>
  live.filter((e) => e.passage.ref === entry.passage.ref).length > 1 ? `${entry.passage.label} (no. ${index + 1})` : entry.passage.label;

/** "+ Add a passage": a passage of the work, or "+ New passage: verse 2", a plain passage made in the same save. */
function AddPassage({ segment, passages, motifs }: { segment: DraftSegment; passages: EditPassage[] | null; motifs: Motifs }) {
  const id = useId();
  const { doc, update, pending, workPassageRows } = useEditor();
  const known = passages ?? [];
  // The labels a new passage must not take: the passages and the motifs of the work, also of a work picked in this session (rule 34, HSA-394).
  const stored = storedLabels(segment.values.workId, { passages: known, motifs }, workPassageRows);
  const own = lyricsOf(segment).newPassages;
  const others = otherNewPassages(doc, segment);
  const made = [...own, ...others];
  const pick = (value: string) => {
    if (value.startsWith(NEW_PREFIX)) return update((d) => addNewPassage(d, segment.key, value.slice(NEW_PREFIX.length) as LabelledRole, stored));
    if (others.some((p) => p.key === value)) return update((d) => addOtherNewPassage(d, segment.key, value));
    const passage = known.find((p) => String(p.id) === value);
    const fresh = own.find((p) => p.key === value);
    const chosen: LyricPassage | null = passage ? storedPassage(passage) : fresh ? { ref: fresh.key, label: fresh.label } : null;
    if (chosen) update((d) => addEntry(d, segment.key, chosen));
  };
  return (
    <span className="flex flex-wrap items-center gap-2">
      <label htmlFor={id} className="text-small font-semibold">
        + Add a passage
      </label>
      <select id={id} value="" disabled={pending || passages === null} className={`${COMPACT_INPUT_CLASS} w-56`} onChange={(e) => pick(e.target.value)}>
        <option value="">{passages === null ? "Reading the passages…" : "Pick a passage"}</option>
        {known.length > 0 ? (
          <optgroup label="This work's passages">
            {known.map((passage) => (
              <option key={passage.id} value={String(passage.id)}>
                {passage.label}
              </option>
            ))}
          </optgroup>
        ) : null}
        {made.length > 0 ? (
          <optgroup label="New in this save">
            {made.map((passage) => (
              <option key={passage.key} value={passage.key}>
                {passage.label}
              </option>
            ))}
          </optgroup>
        ) : null}
        <optgroup label="A new passage">
          {NEW_ROLES.map((role) => (
            <option key={role} value={`${NEW_PREFIX}${role}`}>
              + New passage: {nextPassageLabel(doc, segment, role, stored)}
            </option>
          ))}
        </optgroup>
      </select>
    </span>
  );
}

/** The stored passages covered that the curator removed: left out, until the draft saves. Keep takes one back. */
function LeftOut({ segment, name }: { segment: DraftSegment; name: string }) {
  const { update, pending } = useEditor();
  const removed = lyricsOf(segment).portion.filter((e) => e.removed);
  if (removed.length === 0) return null;
  return (
    <ul aria-label={`Passages left out on ${name}`} className="flex flex-col">
      {removed.map((entry) => (
        <li key={entry.key} className={`flex flex-wrap items-center gap-2 ${markClass("removed")}`}>
          <MarkWord kind="removed" />
          <span className="line-through">{entry.passage.label}</span>
          <button type="button" disabled={pending} className={TEXT_BUTTON_CLASS} onClick={() => update((d) => keepEntry(d, segment.key, entry.key))}>
            Keep {entry.passage.label} in the passages covered
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * "Passages covered, in order" (item 79): empty means not listed. "Fill in from the words version"
 * lists its places; removing an entry (×) records that passage as left out.
 */
function PassagesCovered({ segment, name, passages, found, motifs }: { segment: DraftSegment; name: string; passages: EditPassage[] | null; found: EditVersionLyrics | null; motifs: Motifs }) {
  const { update, pending } = useEditor();
  const live = liveEntries(segment);
  const hasWork = segment.values.workId !== null || !!segment.newWork;
  const places = found?.places ?? [];
  return (
    <section aria-label={`Passages covered on ${name}`} className="flex flex-col gap-1">
      <h4 className="text-small font-semibold">Passages covered, in order</h4>
      {!hasWork ? <p className={HINT_CLASS}>The row names no work, so it has no passages to cover.</p> : null}
      {hasWork && live.length === 0 ? (
        <div className="flex flex-col gap-1">
          <span className="flex flex-wrap items-center gap-3">
            <span className="text-small text-muted">not listed</span>
            {places.length > 0 ? (
              <button type="button" disabled={pending} className={TEXT_BUTTON_CLASS} onClick={() => update((d) => fillFromVersion(d, segment.key, places))}>
                + Fill in from the words version ({places.length} {places.length === 1 ? "place" : "places"})
              </button>
            ) : null}
          </span>
          <LineHint>Leave it empty until someone checks the tape.</LineHint>
        </div>
      ) : null}
      {live.length > 0 ? (
        <ol aria-label={`Passages covered, in order, on ${name}`} className="flex flex-col">
          {live.map((entry, i) => (
            <EntryRow key={entry.key} segment={segment} entry={entry} label={entryLabel(live, entry, i)} number={i + 1} count={live.length} where={name} />
          ))}
        </ol>
      ) : null}
      <LeftOut segment={segment} name={name} />
      {hasWork ? (
        <span className="flex flex-wrap items-center gap-3">
          <AddPassage segment={segment} passages={passages} motifs={motifs} />
          {live.length > 1 ? <span className={HINT_CLASS}>Drag a number, or use Alt ↑ and Alt ↓, to reorder.</span> : null}
        </span>
      ) : null}
    </section>
  );
}

/**
 * What was sung, in the opened row's Words & notes band (HSA-372): the variants used of the
 * row's words version, the passages covered in order, and the renditions. The words and tune
 * versions stay in the What band. Every change goes into the draft at once.
 */
export function SegmentWords({ segment, name, passages, motifs }: DetailProps & { passages: EditPassage[] | null; motifs: Motifs }) {
  const found = useVersionLyrics(segment.values.wordsVersion?.id ?? null);
  return (
    <div className="flex flex-col gap-3">
      {/* HSA-373: the work's lyric page, in this show's draft. */}
      <LyricsLink segment={segment}>Lyrics of {segment.workLabel ?? "the work"}</LyricsLink>
      <VariantsUsed segment={segment} name={name} found={found} />
      <PassagesCovered segment={segment} name={name} passages={passages} found={found} motifs={motifs} />
      <Renditions segment={segment} name={name} passages={passages} />
    </div>
  );
}
