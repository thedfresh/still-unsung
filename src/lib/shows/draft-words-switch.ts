import { placeMarks, placeStates, type PassageState, type PerformanceSquares } from "@/lib/data/progress/rules";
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

/**
 * The row's portion as the rules read it (`placeMarks`, `placeStates`): each live entry's passage,
 * its not-heard mark and the place the switch gave it. A song's performance list reads the stored
 * portion the same way (HSA-535).
 */
export const portionMarks = (segment: DraftSegment) => liveEntries(segment).map((entry) => ({ passageId: passageIdOf(entry), notHeard: entry.notHeard === true, place: entry.place }));

/**
 * The squares of a row of a song's performance list as the show's draft has them (HSA-535), so
 * the open performance's row shows what its switches show before a save. `version` is the stored
 * words version with its places. "new version" when the draft names another words version, whose
 * places the list does not have.
 */
export function draftSquares(segment: DraftSegment, version: { id: number; places: readonly number[] } | null): PerformanceSquares | "new version" {
  const chosen = segment.values.wordsVersion;
  if (!chosen) return null;
  if (!version || version.id !== chosen.id) return "new version";
  return placeStates(version.places.map((passageId) => ({ passageId })), portionMarks(segment)) ?? "order";
}

/** The switches of a row, one per place of its words version; null when its portion does not follow the version's order. */
export function placeSwitches(segment: DraftSegment, places: readonly EditChoice[]): PlaceSwitch[] | null {
  const live = liveEntries(segment);
  const marks = placeMarks(
    places.map((place) => ({ passageId: place.id })),
    portionMarks(segment),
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
 * comes back when it fits the place, so any order of off and on leaves no change. Nothing changes
 * when the portion does not follow the version's order.
 */
export function setPlaceState(doc: DraftDoc, segmentKey: string, places: readonly EditChoice[], at: number, state: PassageState): DraftDoc {
  const segment = segmentOf(doc, segmentKey);
  const switches = segment ? placeSwitches(segment, places) : null;
  const current = switches?.[at];
  if (!segment || !switches || !current || current.state === state) return doc;
  if (current.entryKey !== null) {
    const placed = withPlaces(doc, segmentKey, placeOfEntries(switches));
    return state === "notSung" ? leaveOut(placed, segmentKey, current.entryKey) : setNotHeard(placed, segmentKey, current.entryKey, state === "notHeard");
  }
  return turnOn(doc, segmentKey, segment, switches, places, at, state === "notHeard");
}

/**
 * "Fill in from the words version", while no passage is covered: each place in order. A stored
 * entry taken off in this draft comes back at the place it fits, with its own marks, so its
 * renditions keep their link. A place with no such entry takes a new one.
 */
export function fillFromVersion(doc: DraftDoc, segmentKey: string, places: readonly EditChoice[]): DraftDoc {
  const start = segmentOf(doc, segmentKey);
  if (!start || liveEntries(start).length > 0) return doc;
  return places.reduce((d, _, at) => {
    const segment = segmentOf(d, segmentKey)!;
    const switches = placeSwitches(segment, places);
    return switches && switches[at].entryKey === null ? turnOn(d, segmentKey, segment, switches, places, at, null) : d;
  }, doc);
}

/** The place each live entry covers, by its key. */
const placeOfEntries = (switches: readonly PlaceSwitch[]): Map<string, number> =>
  new Map(switches.flatMap((one, place) => (one.entryKey === null ? [] : [[one.entryKey, place] as const])));

/**
 * The stored entry of the place's passage that this draft took off and that fits the place: its
 * stored position lies between the stored positions of the live entries before and after the place.
 * Of two that fit, the one whose turn among the stored entries of its passage matches the place's
 * turn among the places of its passage. Undefined when none fits: the place then takes a new entry.
 */
function removedEntryFor(segment: DraftSegment, switches: readonly PlaceSwitch[], places: readonly EditChoice[], at: number): DraftPortionEntry | undefined {
  const all = lyricsOf(segment).portion;
  const ref = storedPassage(places[at]).ref;
  const positionOf = new Map(all.filter((entry) => entry.id !== null).map((entry) => [entry.key, entry.position]));
  const positions = (some: readonly PlaceSwitch[]) => some.flatMap((one) => (one.entryKey !== null && positionOf.has(one.entryKey) ? [positionOf.get(one.entryKey)!] : []));
  const low = Math.max(-Infinity, ...positions(switches.slice(0, at)));
  const high = Math.min(Infinity, ...positions(switches.slice(at + 1)));
  const fits = all.filter((entry) => entry.removed && entry.id !== null && entry.passage.ref === ref && entry.position > low && entry.position < high);
  const ofPassage = all.filter((entry) => entry.id !== null && entry.passage.ref === ref).sort((a, b) => a.position - b.position);
  const turn = places.slice(0, at).filter((place) => place.id === places[at].id).length;
  return fits.find((entry) => ofPassage.indexOf(entry) === turn) ?? fits[0];
}

/**
 * Turn on the place `at`, which has no entry: bring back the stored entry that fits it, or add a
 * new one after the entries of the places before it. `notHeard` null keeps a stored entry's own mark.
 */
function turnOn(doc: DraftDoc, segmentKey: string, segment: DraftSegment, switches: readonly PlaceSwitch[], places: readonly EditChoice[], at: number, notHeard: boolean | null): DraftDoc {
  const to = switches.slice(0, at).filter((one) => one.entryKey !== null).length;
  const removed = removedEntryFor(segment, switches, places, at);
  let added: DraftDoc;
  if (removed) {
    added = keepEntry(doc, segmentKey, removed.key);
    if (notHeard !== null) added = setNotHeard(added, segmentKey, removed.key, notHeard);
  } else added = addEntry(doc, segmentKey, storedPassage(places[at]), notHeard ?? false);
  const key = removed?.key ?? liveEntries(segmentOf(added, segmentKey)!).at(-1)!.key;
  return moveEntryTo(withPlaces(added, segmentKey, new Map([...placeOfEntries(switches), [key, at]])), segmentKey, key, to);
}
