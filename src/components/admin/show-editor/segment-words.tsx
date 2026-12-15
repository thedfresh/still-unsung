"use client";

import { NEW_VARIANT_NOTE } from "@/lib/data/wording/joined";
import { useState, type ReactNode } from "react";
import { ChoicePicker } from "@/components/admin/ui/choice-picker";
import { KeptDraftLink } from "@/components/admin/drafts/kept-draft-link";
import { draftVariantsOf, joinedLyricsHref } from "@/lib/drafts/joined";
import { ListButton } from "@/components/admin/record-editor/controls";
import { LineHint } from "@/components/admin/ui/compact";
import { IconAction } from "@/components/admin/ui/icon-action";
import { CancelClose } from "@/components/admin/ui/cancel-close";
import { ListRow, RowList } from "@/components/admin/ui/list-row";
import { COMPACT_CHOICE_CLASS, COMPACT_CHOICE_INPUT_CLASS, HINT_CLASS, TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import type { LabelledRole } from "@/lib/lyrics/labels";
import { addEntry, addNewPassage, addOtherNewPassage, keepEntry, liveEntries, lyricsOf, moveEntryTo, leaveOut, nextPassageLabel, otherNewPassages, storedLabels, storedPassage, tickVariant, type DraftPortionEntry, type DraftTick, type LyricPassage } from "@/lib/shows/draft-lyrics";
import { fillFromVersion } from "@/lib/shows/draft-words-switch";
import { entryWords } from "@/lib/shows/draft-panels";
import { itemNames } from "@/lib/data/labels/item-label";
import type { DraftSegment } from "@/lib/shows/draft";
import type { EditPassage, EditVersionLyrics, EditWorkPassages } from "@/lib/shows/edit-types";
import { markClass, MarkWord, useEditor } from "./editor-context";
import { useShowEntryPanel } from "./entry-menu";

/** The roles a new passage can take from the row, each labelled by the next free number. */
const NEW_ROLES: readonly LabelledRole[] = ["VERSE", "CHORUS", "REFRAIN", "BRIDGE"];
const NEW_PREFIX = "new:";

/** The labels of the row's work's motifs, as the work's read gives them (HSA-394). */
export type Motifs = EditWorkPassages["motifs"];

/** The row's work as stored: only a stored work has a lyric page (HSA-373). A work this save makes has none yet. */
const storedWorkOf = (segment: DraftSegment): number | null => (segment.newWork ? null : segment.values.workId);

/**
 * A link that opens the row's work's lyric page in this show's draft (HSA-373), in the same tab.
 * The draft is kept on the server first, so the lyric page opens it.
 */
export function LyricsLink({ segment, children, declare }: { segment: DraftSegment; children: ReactNode; declare?: { versionId: number | null } }) {
  const { doc, leave, pending } = useEditor();
  const workId = storedWorkOf(segment);
  if (workId === null) return null;
  return (
    <KeptDraftLink href={joinedLyricsHref(doc.showId, segment.key, workId, declare)} keep={leave} disabled={pending} className={TEXT_BUTTON_CLASS}>
      {children} <span aria-hidden="true">↗</span>
    </KeptDraftLink>
  );
}

/**
 * "+ Declare a variant", the list's add button (HSA-513): it keeps the draft on the server, then
 * opens the work's lyric page in this show's draft, as `LyricsLink` does.
 */
function DeclareVariant({ segment, versionId }: { segment: DraftSegment; versionId: number | null }) {
  const { doc, leave, pending } = useEditor();
  const workId = storedWorkOf(segment);
  if (workId === null) return null;
  const href = joinedLyricsHref(doc.showId, segment.key, workId, { versionId });
  // A draft the server did not keep stays on this page; the editor says so.
  return <ListButton label="Declare a variant" disabled={pending} onClick={() => void leave().then((kept) => (kept ? window.location.assign(href) : undefined))} />;
}

/** A tick of a variant in the list: a stored one by its ID, or one declared in this draft by its `ref` (HSA-373). */
interface ListedVariant {
  id: number;
  label: string;
  ref?: string;
}

/**
 * "Variants" (HSA-534): the variants of the row's words version it ticks (rule 28). "Tick a
 * variant" lists the others of the version, each with its tick.
 */
export function VariantsUsed({ segment, name, found }: { segment: DraftSegment; name: string; found: EditVersionLyrics | null }) {
  const { doc, update, pending, marks } = useEditor();
  // While "Tick a variant" is open: the variants ticked when it opened, so Cancel puts them back (HSA-555).
  const [tickedBefore, setTickedBefore] = useState<ListedVariant[] | null>(null);
  const picking = tickedBefore !== null;
  const version = segment.values.wordsVersion;
  const ticks = lyricsOf(segment).ticks.filter((t) => !t.removed);
  // The stored variants of the words version, then those declared on its lyric page in this draft (HSA-373).
  const declared = draftVariantsOf(doc, storedWorkOf(segment), version?.id ?? null).map((v): ListedVariant => ({ id: 0, label: v.label, ref: v.ref }));
  const ofVersion: ListedVariant[] = [...(found?.variants ?? []), ...declared];
  const same = (tick: DraftTick, variant: ListedVariant) => (variant.ref ? tick.variantRef === variant.ref : !tick.variantRef && tick.variant.id === variant.id);
  // A ticked variant stays listed while the read runs, and a tick of another version stays until it is taken off.
  const all = [...ofVersion, ...ticks.filter((t) => !ofVersion.some((v) => same(t, v))).map((t): ListedVariant => ({ ...t.variant, ref: t.variantRef }))];
  // A row shows its ticks; "Tick a variant" shows every variant of the version.
  const ticked = (variant: ListedVariant) => ticks.some((t) => same(t, variant));
  const listed = picking ? all : all.filter(ticked);
  // Cancel and ×: close the list and put each tick back as it was when the list opened.
  const cancelPicking = () => {
    const before = tickedBefore ?? [];
    const was = (variant: ListedVariant) => before.some((b) => (variant.ref ? b.ref === variant.ref : !b.ref && b.id === variant.id));
    update((d) => all.filter((variant) => was(variant) !== ticked(variant)).reduce((doc, variant) => tickVariant(doc, segment.key, { id: variant.id, label: variant.label }, was(variant), variant.ref), d));
    setTickedBefore(null);
  };
  return (
    <section aria-label={`Variants used on ${name}`} className="flex flex-col gap-1">
      <h4 className="text-small font-semibold text-kind-words">{version ? `Variants, of ${version.label}` : "Variants"}</h4>
      {!version ? <p className={HINT_CLASS}>None can be picked: the row names no words version.</p> : null}
      {version && found && all.length === 0 ? <p className={HINT_CLASS}>The words version has no variants yet.</p> : null}
      {!picking && all.length > listed.length ? <ListButton label="Tick a variant" words={`Tick a variant used on ${name}`} disabled={pending} onClick={() => setTickedBefore(all.filter(ticked))} /> : null}
      {picking ? (
        <span className="flex flex-wrap items-center gap-2">
          <button type="button" className={TEXT_BUTTON_CLASS} disabled={pending} aria-label={`Done: keep the variants ticked on ${name}`} onClick={() => setTickedBefore(null)}>
            Done
          </button>
          <CancelClose cancelName={`Cancel the ticks of variants on ${name}`} closeWords={`Close the variants of ${name} without ticking`} disabled={pending} onCancel={cancelPicking} />
        </span>
      ) : null}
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
      {version ? <DeclareVariant segment={segment} versionId={version.id} /> : null}
    </section>
  );
}

/**
 * One passage covered on the one row pattern (HSA-512): its number and label. The handle, Alt ↑
 * and Alt ↓ and the ⋯ move it; the ⋯ also opens its notes, mentions and changes, and deletes it,
 * which records the passage as left out.
 */
function EntryRow({ segment, entry, label, number, count, where }: { segment: DraftSegment; entry: DraftPortionEntry; label: string; number: number; count: number; where: string }) {
  const { update, pending, marks } = useEditor();
  const name = entryWords({ passage: { ...entry.passage, label } }, where);
  const mark = marks.get(entry.key);
  const panel = useShowEntryPanel(entry, name);
  return (
    <ListRow
      rowKey={entry.key}
      name={name}
      index={number - 1}
      count={count}
      disabled={pending}
      change={mark}
      onMove={(to) => update((d) => moveEntryTo(d, segment.key, entry.key, to))}
      panel={panel}
      onDelete={() => update((d) => leaveOut(d, segment.key, entry.key))}
    >
      <span className="flex min-h-8 flex-wrap items-center gap-2 text-small" data-entry={number}>
        <span className="w-6 text-right text-muted">{number}</span>
        <span className="font-semibold">{entry.passage.label}</span>
        {entry.passage.ref.startsWith("p-") ? null : <span className={HINT_CLASS}>new passage, made in this save</span>}
      </span>
    </ListRow>
  );
}

/** The names of the entries' controls: each by its passage; a passage that comes more than once gets "no. 1", "no. 2" (`itemNames`), so each name is unique. */
const entryLabels = (live: DraftPortionEntry[]) => itemNames(live, (entry) => entry.passage.label, "passage");

/**
 * "+ Add a passage" opens the picker line (HSA-513): a passage of the work, one made in this save,
 * or "+ New passage: verse 2", a plain passage the save makes on the work. Each new role is its own
 * option, because the label is the role's next free number.
 */
function AddPassage({ segment, passages, motifs, name }: { segment: DraftSegment; passages: EditPassage[] | null; motifs: Motifs; name: string }) {
  const [adding, setAdding] = useState(false);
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
  if (passages === null) return <p className={HINT_CLASS}>Reading the passages…</p>;
  if (!adding) return <ListButton label="Add a passage" words={`Add a passage to ${name}`} disabled={pending} onClick={() => setAdding(true)} />;
  const choices = [
    ...known.map((passage) => ({ key: String(passage.id), label: passage.label, detail: "this work's passage" })),
    ...made.map((passage) => ({ key: passage.key, label: passage.label, detail: "new in this save" })),
    ...NEW_ROLES.map((role) => ({ key: `${NEW_PREFIX}${role}`, label: `+ New passage: ${nextPassageLabel(doc, segment, role, stored)}` })),
  ];
  return (
    <ChoicePicker
      label="Passage to add"
      word="passage"
      value={null}
      choices={choices}
      emptyText="None picked yet"
      startOpen
      onClose={() => setAdding(false)}
      onPick={(key) => {
        if (key !== null) pick(key);
        setAdding(false);
      }}
    />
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
 * lists its places; removing an entry (×) records that passage as left out. The "Words sung" card
 * shows it in place of the switches when the portion does not follow the version (HSA-534).
 */
export function PassagesCovered({ segment, name, passages, found, motifs }: { segment: DraftSegment; name: string; passages: EditPassage[] | null; found: EditVersionLyrics | null; motifs: Motifs }) {
  const { update, pending } = useEditor();
  const live = liveEntries(segment);
  const labels = entryLabels(live);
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
              <ListButton label={`Fill in from the words version (${places.length} ${places.length === 1 ? "place" : "places"})`} disabled={pending} onClick={() => update((d) => fillFromVersion(d, segment.key, places))} />
            ) : null}
          </span>
          <LineHint>Leave it empty until someone checks the tape.</LineHint>
        </div>
      ) : null}
      {live.length > 0 ? (
        <RowList label={`Passages covered, in order, on ${name}`} onReorder={pending ? undefined : (from, to) => update((d) => moveEntryTo(d, segment.key, live[from].key, to))}>
          {live.map((entry, i) => (
            <EntryRow key={entry.key} segment={segment} entry={entry} label={labels[i]} number={i + 1} count={live.length} where={name} />
          ))}
        </RowList>
      ) : null}
      <LeftOut segment={segment} name={name} />
      {hasWork ? <AddPassage segment={segment} passages={passages} motifs={motifs} name={name} /> : null}
    </section>
  );
}
