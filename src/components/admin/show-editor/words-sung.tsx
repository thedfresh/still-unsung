"use client";

import { useState } from "react";
import { ListButton } from "@/components/admin/record-editor/controls";
import { LineHint } from "@/components/admin/ui/compact";
import { HINT_CLASS, TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import { nextPassageState, type PassageState } from "@/lib/data/progress/rules";
import { PASSAGE_STATE_WORDS } from "@/lib/data/wording/passages";
import type { DraftSegment } from "@/lib/shows/draft";
import { liveEntries, storedPassage } from "@/lib/shows/draft-lyrics";
import { fillFromVersion, placeSwitches, setPlaceState, type PlaceSwitch } from "@/lib/shows/draft-words-switch";
import type { EditChoice, EditPassage, EditVersionLyrics } from "@/lib/shows/edit-types";
import { itemNames } from "@/lib/data/labels/item-label";
import { useEditor } from "./editor-context";
import { Renditions } from "./segment-renditions";
import { LyricsLink, PassagesCovered, VariantsUsed, type Motifs } from "./segment-words";
import { useVersionLyrics } from "./use-work-passages";

/** The switch's look in each state: Sung in the words colour, Not heard in the doubt tint, Not sung white. */
const SWITCH_CLASS: Record<PassageState, string> = {
  sung: "border-transparent bg-kind-words text-paper",
  notHeard: "border-transparent bg-doubt-tint text-doubt",
  notSung: "border-ground-line bg-paper text-muted",
};
const BAR_CLASS: Record<PassageState, string> = { sung: "bg-kind-words/30", notHeard: "bg-doubt/25", notSung: "bg-hairline" };
/** The two bars that stand for a passage's lines, a little different from row to row. */
const BAR_WIDTHS = [
  ["w-[92%]", "w-[70%]"],
  ["w-[80%]", "w-[60%]"],
  ["w-[88%]", "w-[74%]"],
  ["w-[90%]", "w-[66%]"],
] as const;

/** One place of the words version: its passage, its lines as two bars, and the switch (104 × 32 px). */
function PlaceRow({ one, name, at, disabled, onCycle }: { one: PlaceSwitch; name: string; at: number; disabled: boolean; onCycle: () => void }) {
  const [first, second] = BAR_WIDTHS[at % BAR_WIDTHS.length];
  const words = PASSAGE_STATE_WORDS[one.state];
  return (
    <li data-place={at + 1} className="flex min-h-10 items-center gap-3">
      <span className="w-20 flex-none text-small text-kind-words">{one.place.label}</span>
      <span aria-hidden="true" className="flex min-w-0 flex-1 flex-col gap-1">
        <span className={`h-1.5 rounded-full ${BAR_CLASS[one.state]} ${first}`} />
        <span className={`h-1.5 rounded-full ${BAR_CLASS[one.state]} ${second}`} />
      </span>
      <button
        type="button"
        disabled={disabled}
        aria-label={`${name}: ${words}`}
        title={`Change to ${PASSAGE_STATE_WORDS[nextPassageState(one.state)]}`}
        className={`inline-flex h-8 w-26 flex-none items-center justify-center rounded-full border text-small font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${SWITCH_CLASS[one.state]}`}
        onClick={onCycle}
      >
        {words}
      </button>
    </li>
  );
}

/**
 * One switch per place of the words version, in order (HSA-534): a tap cycles Sung → Not heard →
 * Not sung and writes the row's portion (item 190). An empty portion can take every place at once.
 */
function PlaceSwitches({ segment, name, places, switches }: { segment: DraftSegment; name: string; places: readonly EditChoice[]; switches: PlaceSwitch[] }) {
  const { update, pending } = useEditor();
  // Each switch by its passage; a passage the version sings twice gets "no. 1", "no. 2" (HSA-538).
  const names = itemNames(switches, (one) => one.place.label, "passage");
  return (
    <section aria-label={`Passages sung on ${name}`} className="flex flex-col gap-1">
      <ol className="flex flex-col">
        {switches.map((one, at) => (
          <PlaceRow key={at} one={one} name={names[at]} at={at} disabled={pending} onCycle={() => update((d) => setPlaceState(d, segment.key, places, at, nextPassageState(one.state)))} />
        ))}
      </ol>
      {liveEntries(segment).length === 0 ? (
        <span className="flex flex-wrap items-center gap-3">
          <ListButton label={`Fill in from the words version (${places.length} ${places.length === 1 ? "place" : "places"})`} disabled={pending} onClick={() => update((d) => fillFromVersion(d, segment.key, places))} />
          <LineHint>Leave every place Not sung until someone checks the tape.</LineHint>
        </span>
      ) : null}
    </section>
  );
}

/** Why the passages show as an ordered list and not as switches; null when the switches show; "" for no note. */
function listNote(segment: DraftSegment, found: EditVersionLyrics | null, switches: PlaceSwitch[] | null): string | null {
  if (segment.values.workId === null && !segment.newWork) return "";
  if (!segment.values.wordsVersion) return "Pick the version of the words to mark each of its passages Sung, Not heard or Not sung.";
  if (found === null) return "Reading the passages of the words version…";
  if (found.places.length === 0) return "The words version lists no passages yet, so the passages covered show as a list.";
  if (switches === null && hasOtherPassage(segment, found.places)) return "These passages include a passage that is not in this version, so they show as an ordered list.";
  if (switches === null) return "These passages repeat a passage or leave the words version's order, so they show as an ordered list.";
  return null;
}

/** True when a passage covered is not a place of the words version (another passage of the work, or a new one). */
const hasOtherPassage = (segment: DraftSegment, places: readonly EditChoice[]): boolean =>
  liveEntries(segment).some((entry) => !places.some((place) => storedPassage(place).ref === entry.passage.ref));

/**
 * The body of the "Words sung" card (HSA-534): the switches of the words version's places, or the
 * ordered list with a note that says why; then the variants, the renditions ("This show only")
 * and the link to the work's lyric page.
 */
export function WordsSung({ segment, name, passages, motifs }: { segment: DraftSegment; name: string; passages: EditPassage[] | null; motifs: Motifs }) {
  const found = useVersionLyrics(segment.values.wordsVersion?.id ?? null);
  // The ordered-list view belongs to one row: ‹ › to another row shows its switches again.
  const [listRow, setListRow] = useState<string | null>(null);
  const asList = listRow === segment.key;
  const setAsList = (on: boolean) => setListRow(on ? segment.key : null);
  const places = found?.places ?? [];
  const switches = places.length > 0 ? placeSwitches(segment, places) : null;
  const note = listNote(segment, found, switches);
  return (
    <div className="flex flex-col gap-3">
      {note === null && !asList ? (
        <PlaceSwitches segment={segment} name={name} places={places} switches={switches!} />
      ) : (
        <>
          {note ? <p className={HINT_CLASS}>{note}</p> : null}
          <PassagesCovered segment={segment} name={name} passages={passages} found={found} motifs={motifs} />
        </>
      )}
      {note === null ? (
        <button type="button" className={`${TEXT_BUTTON_CLASS} self-start`} onClick={() => setAsList(!asList)}>
          {asList ? "Show a switch for each passage" : "Edit the passages as an ordered list"}
        </button>
      ) : null}
      <div className="flex flex-col gap-3 border-t border-hairline pt-3">
        <VariantsUsed segment={segment} name={name} found={found} />
        <Renditions segment={segment} name={name} passages={passages} />
        {/* HSA-373: the work's lyric page, in this show's draft. */}
        <LyricsLink segment={segment}>Lyrics of {segment.workLabel ?? "the work"}</LyricsLink>
      </div>
    </div>
  );
}
