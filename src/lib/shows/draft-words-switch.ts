import { placeMarks, type PassageState } from "@/lib/data/progress/rules";
import type { DraftDoc, DraftSegment } from "./draft";
import { addEntry, keepEntry, leaveOut, liveEntries, lyricsOf, moveEntryTo, setNotHeard, storedPassage, type DraftPortionEntry } from "./draft-lyrics";
import { segmentOf, withSegment } from "./draft-segment";
import type { EditChoice } from "./edit-types";

/**
 * The words-sung switch of the segment panel (HSA-534): one switch per place of the row's words
 * version, which writes the row's portion as item 190 says. Sung is a portion entry, not heard is
 * an entry marked `notHeard`, not sung is no entry. The rule that lays the portion on the places is
 * `placeMarks`. Pure functions: no database, no React.
 */

/** One switch: the place of the version (its passage), its state, and the entry that covers it. */
export interface PlaceSwitch {
  place: EditChoice;
  state: PassageState;
  entryKey: string | null;
}

/** The stored passage an entry covers; null for a passage this draft makes. */
const passageIdOf = (entry: DraftPortionEntry): number | null => (entry.passage.ref.startsWith("p-") ? Number(entry.passage.ref.slice(2)) : null);

/** The switches of a row, one per place of its words version; null when its portion does not follow the version's order. */
export function placeSwitches(segment: DraftSegment, places: readonly EditChoice[]): PlaceSwitch[] | null {
  const live = liveEntries(segment);
  const marks = placeMarks(
    places.map((place) => ({ passageId: place.id })),
    live.map((entry) => ({ passageId: passageIdOf(entry), notHeard: entry.notHeard === true, place: entry.place })),
  );
  return marks && marks.map((mark, at) => ({ place: places[at], state: mark.state, entryKey: mark.entry === null ? null : live[mark.entry].key }));
}

/** Each entry, with `place` set to the place it covers now or will cover, so a later switch does not move it to another place of its passage. */
function withPlaces(doc: DraftDoc, segmentKey: string, placeOf: ReadonlyMap<string, number>): DraftDoc {
  return withSegment(doc, segmentKey, (segment) => {
    const lyrics = lyricsOf(segment);
    return { ...segment, lyrics: { ...lyrics, portion: lyrics.portion.map((entry) => (placeOf.has(entry.key) ? { ...entry, place: placeOf.get(entry.key) } : entry)) } };
  });
}

/**
 * Set the place `at` of the words version to a state. A new entry goes in the portion after the
 * entries of the places before it. A stored entry of the passage that was taken off in this draft
 * comes back, so a full cycle of the switch leaves no change. Nothing changes when the portion does
 * not follow the version's order.
 */
export function setPlaceState(doc: DraftDoc, segmentKey: string, places: readonly EditChoice[], at: number, state: PassageState): DraftDoc {
  const segment = segmentOf(doc, segmentKey);
  const switches = segment ? placeSwitches(segment, places) : null;
  const current = switches?.[at];
  if (!segment || !switches || !current || current.state === state) return doc;
  const placeOf = new Map(switches.flatMap((one, place) => (one.entryKey === null ? [] : [[one.entryKey, place] as const])));
  if (current.entryKey !== null) {
    const placed = withPlaces(doc, segmentKey, placeOf);
    return state === "notSung" ? leaveOut(placed, segmentKey, current.entryKey) : setNotHeard(placed, segmentKey, current.entryKey, state === "notHeard");
  }
  const to = switches.slice(0, at).filter((one) => one.entryKey !== null).length;
  const notHeard = state === "notHeard";
  const passage = storedPassage(current.place);
  const removed = lyricsOf(segment).portion.find((entry) => entry.removed && entry.passage.ref === passage.ref);
  const added = removed ? setNotHeard(keepEntry(doc, segmentKey, removed.key), segmentKey, removed.key, notHeard) : addEntry(doc, segmentKey, passage, notHeard);
  const key = removed?.key ?? liveEntries(segmentOf(added, segmentKey)!).at(-1)!.key;
  return moveEntryTo(withPlaces(added, segmentKey, new Map([...placeOf, [key, at]])), segmentKey, key, to);
}
