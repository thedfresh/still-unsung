import { newKey, type DraftDoc, type DraftSegment, type DraftSet } from "./draft";
import { moveSegment, segmentSpots } from "./draft-ops";
import type { Placement } from "./edit-edits";
import type { EditAttached, EditChoice } from "./edit-types";
import { setNumberOf } from "@/lib/data/rules/set-numbers";

/**
 * What the setlist rows do to the draft when they move, split, are deleted or come back: each
 * function takes the working copy and returns a new one. Pure functions: no database, no React.
 * A set is a flat list (item 148). A deleted stored row stays in the list, marked `removed`, until
 * the draft saves.
 */

const live = (segment: DraftSegment) => !segment.removed;

/** Where moved rows go: a set, and a place in it (the end, before a row, or after a row). */
export interface Destination {
  setKey: string;
  at: Extract<Placement, { kind: "end" | "before" | "after" }>;
}

/** The sets the user sees: a deleted set is out. */
export const liveSets = (doc: DraftDoc): DraftSet[] => doc.sets.filter((set) => !set.removed);

/** The keys of the live rows of the show, in reading order, for a Shift-click range. */
export const rowKeys = (doc: DraftDoc): string[] => doc.sets.flatMap((set) => set.segments.filter(live).map((s) => s.key));

/** The set a row is in. */
export const setOfRow = (doc: DraftDoc, key: string): DraftSet | undefined => doc.sets.find((set) => set.segments.some((s) => s.key === key));

/** The selected rows that are not deleted, in reading order, each with its set. */
export function headsOf(doc: DraftDoc, keys: Iterable<string>): Array<{ set: DraftSet; segment: DraftSegment }> {
  const wanted = new Set(keys);
  return doc.sets.flatMap((set) => set.segments.filter((segment) => wanted.has(segment.key) && live(segment)).map((segment) => ({ set, segment })));
}

/** Move rows to a place in a set. The moved rows keep their order. Nothing moves when the place is a moved row. */
export function relocate(doc: DraftDoc, keys: Iterable<string>, to: Destination): DraftDoc {
  const heads = headsOf(doc, keys);
  if (heads.length === 0 || !doc.sets.some((s) => s.key === to.setKey)) return doc;
  const moving = new Set(heads.map((h) => h.segment.key));
  if (to.at.kind !== "end" && moving.has(to.at.key)) return doc;
  const rest = doc.sets.map((set) => ({ ...set, segments: set.segments.filter((s) => !moving.has(s.key)) }));
  const target = rest.find((s) => s.key === to.setKey)!;
  const near = to.at.kind === "end" ? undefined : target.segments.findIndex((s) => s.key === (to.at as { key: string }).key);
  if (near !== undefined && near < 0) return doc;
  const at = near === undefined ? target.segments.length : to.at.kind === "before" ? near : near + 1;
  const inserted = heads.map((h) => ({ ...h.segment, moved: true }));
  return { ...doc, sets: rest.map((set) => (set.key === to.setKey ? { ...set, segments: [...set.segments.slice(0, at), ...inserted, ...set.segments.slice(at)] } : set)) };
}

/** Whether a row can step one place up or down, within its set or across a setbreak. */
export function canStep(doc: DraftDoc, key: string, direction: -1 | 1): boolean {
  const set = setOfRow(doc, key);
  const segment = set?.segments.find((s) => s.key === key);
  if (!set || !segment || segment.removed) return false;
  const spots = segmentSpots(set.segments, key);
  if (direction === -1 ? !spots.first : !spots.last) return true;
  return neighbourSet(doc, set, direction) !== undefined;
}

/** The set next to a set, up or down, skipping deleted sets. */
function neighbourSet(doc: DraftDoc, set: DraftSet, direction: -1 | 1): DraftSet | undefined {
  const sets = liveSets(doc);
  return sets[sets.indexOf(set) + direction];
}

/** Move a row one place. Past the first or last row of a set it crosses into the next or the previous set. */
export function stepRow(doc: DraftDoc, key: string, direction: -1 | 1): DraftDoc {
  const set = setOfRow(doc, key);
  if (!set || !canStep(doc, key, direction)) return doc;
  const spots = segmentSpots(set.segments, key);
  if (direction === -1 ? !spots.first : !spots.last) return moveSegment(doc, set.key, key, direction);
  const other = neighbourSet(doc, set, direction)!;
  if (direction === -1) return relocate(doc, [key], { setKey: other.key, at: { kind: "end" } });
  const first = other.segments.find(live);
  return relocate(doc, [key], { setKey: other.key, at: first ? { kind: "before", key: first.key } : { kind: "end" } });
}

/**
 * Move the ticked rows one place each. A row that cannot move holds back the ticked rows behind
 * it, so the rows keep their order.
 */
export function stepRows(doc: DraftDoc, keys: Iterable<string>, direction: -1 | 1): DraftDoc {
  const heads = headsOf(doc, keys).map((h) => h.segment.key);
  const order = direction === -1 ? heads : [...heads].reverse();
  const stuck = new Set<string>();
  let next = doc;
  for (const key of order) {
    const rows = setOfRow(next, key)?.segments.filter(live) ?? [];
    const neighbour = rows[rows.findIndex((s) => s.key === key) + direction];
    if ((neighbour && stuck.has(neighbour.key)) || !canStep(next, key, direction)) {
      stuck.add(key);
      continue;
    }
    next = stepRow(next, key, direction);
  }
  return next;
}

/** The set type that follows a type in the list (First set, then Second set), or the same one at the end. */
export function nextSetTypeId(setTypes: EditChoice[], current: number | undefined): number {
  const at = setTypes.findIndex((t) => t.id === current);
  return (setTypes[at + 1] ?? setTypes[at] ?? setTypes[0])?.id ?? 0;
}

const newSet = (doc: DraftDoc, setTypeId: number): { set: DraftSet; seq: number } => {
  const { key, seq } = newKey(doc, "set");
  return { set: { key, id: null, rev: 0, position: 0, setTypeId, band: null, incompleteReasonId: null, segments: [] }, seq };
};

/** Move rows to a new set at the end of the show. */
export function moveToNewSet(doc: DraftDoc, keys: Iterable<string>, setTypeId: number): DraftDoc {
  if (headsOf(doc, keys).length === 0) return doc;
  const { set, seq } = newSet(doc, setTypeId);
  return relocate({ ...doc, seq, sets: [...doc.sets, set] }, keys, { setKey: set.key, at: { kind: "end" } });
}

/** Whether a row can start a new set: it is a live row with a live row before it. */
export function canBreakBefore(doc: DraftDoc, key: string): boolean {
  const set = setOfRow(doc, key);
  const segment = set?.segments.find((s) => s.key === key);
  return !!set && !!segment && !segment.removed && !segmentSpots(set.segments, key).first;
}


/** The type that has number `n`, in the style of `like` ("Set 2" or "Second set"). */
function typeNumbered(setTypes: EditChoice[], n: number, like: string): EditChoice | undefined {
  const digits = /\d/.test(like);
  const found = setTypes.filter((t) => {
    const number = setNumberOf(t.label);
    return number !== null && !number.plain && number.n === n;
  });
  return found.find((t) => /\d/.test(t.label) === digits) ?? found[0];
}

const labelOf = (setTypes: EditChoice[], id: number) => setTypes.find((t) => t.id === id)?.label ?? "";

/**
 * A setbreak before a row: a new set follows its set, and this row and the rows after it go into
 * it. The new set has the next numbered type ("Second set" after "First set"). A set with the
 * plain type "Set" becomes "First set". The numbered sets after the new one count up by one, so
 * the numbers stay in order. Encore and the other types stay as they are.
 */
export function breakBefore(doc: DraftDoc, key: string, setTypes: EditChoice[]): DraftDoc {
  const set = setOfRow(doc, key);
  if (!set || !canBreakBefore(doc, key)) return doc;
  const here = setNumberOf(labelOf(setTypes, set.setTypeId));
  const next = here ? typeNumbered(setTypes, here.n + 1, labelOf(setTypes, set.setTypeId)) : undefined;
  const { set: created, seq } = newSet(doc, next?.id ?? nextSetTypeId(setTypes, set.setTypeId));
  const after = set.segments.filter(live);
  const from = after.findIndex((s) => s.key === key);
  const at = doc.sets.indexOf(set) + 1;
  const first = here?.plain && next ? typeNumbered(setTypes, 1, labelOf(setTypes, set.setTypeId)) : undefined;
  const sets = doc.sets.map((s, i) => {
    if (s === set && first) return { ...s, setTypeId: first.id };
    if (i < at || s.removed || !next) return s;
    const label = labelOf(setTypes, s.setTypeId);
    const number = setNumberOf(label);
    if (!number || number.plain || number.n < here!.n + 1) return s;
    const shifted = typeNumbered(setTypes, number.n + 1, label);
    return shifted ? { ...s, setTypeId: shifted.id } : s;
  });
  return relocate({ ...doc, seq, sets: [...sets.slice(0, at), created, ...sets.slice(at)] }, after.slice(from).map((s) => s.key), { setKey: created.key, at: { kind: "end" } });
}

// --- Sets: join, delete, restore ---

/** The keys of the live rows of a set. */
export const setRowKeys = (doc: DraftDoc, setKey: string): string[] => (doc.sets.find((s) => s.key === setKey)?.segments ?? []).filter(live).map((s) => s.key);

/** Whether a set can join the set above it: another set is above it. */
export const canJoinAbove = (doc: DraftDoc, setKey: string): boolean => {
  const set = doc.sets.find((s) => s.key === setKey);
  return !!set && !set.removed && liveSets(doc).indexOf(set) > 0;
};

/** What a set takes with it when it is deleted: its rows and what hangs from them. */
export const summarizeSet = (doc: DraftDoc, setKey: string): RemovalSummary => summarizeRemoval(doc, setRowKeys(doc, setKey));

/** Mark a set deleted. A stored set stays in the list, with its rows marked, until the draft saves. */
export function removeSet(doc: DraftDoc, setKey: string): DraftDoc {
  if (!doc.sets.some((s) => s.key === setKey && !s.removed)) return doc;
  const emptied = removeRows(doc, setRowKeys(doc, setKey));
  // A new set with nothing left in it just goes.
  const sets = emptied.sets.flatMap((s) => (s.key !== setKey ? [s] : s.id === null && s.segments.length === 0 ? [] : [{ ...s, removed: true }]));
  return { ...emptied, sets };
}

/** Bring back a deleted set with its stored rows. */
export function restoreSet(doc: DraftDoc, setKey: string): DraftDoc {
  const set = doc.sets.find((s) => s.key === setKey);
  if (!set?.removed) return doc;
  const back = set.segments.filter((s) => s.removed).map((s) => s.key);
  const restored = back.reduce((now, key) => restoreRow(now, key), doc);
  return { ...restored, sets: restored.sets.map((s) => (s.key === setKey ? { ...s, removed: false } : s)) };
}

/**
 * Join a set with the set above it: this setbreak goes. The rows move to the end of the set
 * above, in order, and the set is deleted.
 */
export function joinWithAbove(doc: DraftDoc, setKey: string): DraftDoc {
  const set = doc.sets.find((s) => s.key === setKey);
  if (!set || !canJoinAbove(doc, setKey)) return doc;
  const above = liveSets(doc)[liveSets(doc).indexOf(set) - 1];
  const moved = relocate(doc, setRowKeys(doc, setKey), { setKey: above.key, at: { kind: "end" } });
  return removeSet(moved, setKey);
}

// --- Delete and restore ---

/** What a delete takes with it: how many rows and what hangs from them. */
export interface RemovalSummary {
  rows: number;
  /** For example "2 lyrics entries", in a fixed order. */
  attached: string[];
}

const PHRASES: Array<[EditAttached["type"][], string, string]> = [
  [["PortionEntry", "Appearance", "Rendition"], "lyrics entry", "lyrics entries"],
  [["SegmentVariant"], "variant", "variants"],
  [["VocalEntry"], "vocal entry", "vocal entries"],
  [["LineupEntry"], "lineup entry", "lineup entries"],
  [["Citation"], "citation", "citations"],
  [["Reference"], "reference", "references"],
  [["ExternalId"], "external ID", "external IDs"],
  [["NoteAttachment"], "note", "notes"],
  [["LineupInstrument"], "instrument", "instruments"],
];

/** Words for what hangs from rows, for example "2 lyrics entries", in a fixed order. */
export function describeAttached(attached: EditAttached[]): string[] {
  const words = PHRASES.map(([types, one, many]) => [attached.filter((a) => types.includes(a.type)).length, one, many] as const)
    .filter(([count]) => count > 0)
    .map(([count, one, many]) => `${count} ${count === 1 ? one : many}`);
  // The instruments belong to the lineup entries: "3 lineup entries with 4 instruments".
  const entries = words.findIndex((w) => /lineup entr(y|ies)$/.test(w));
  const instruments = words.findIndex((w) => /instruments?$/.test(w));
  if (entries === -1 || instruments === -1) return words;
  return words.flatMap((w, i) => (i === instruments ? [] : i === entries ? [`${w} with ${words[instruments]}`] : [w]));
}

/** The rows a delete of these rows removes, with the records that hang from them. */
export function summarizeRemoval(doc: DraftDoc, keys: Iterable<string>): RemovalSummary {
  const rows = headsOf(doc, keys).map(({ segment }) => segment);
  return { rows: rows.length, attached: describeAttached(rows.flatMap((r) => (r.id === null ? [] : (r.attached ?? [])))) };
}

/** Delete rows. A new row goes. A stored row is marked removed until the save. */
export function removeRows(doc: DraftDoc, keys: Iterable<string>): DraftDoc {
  const heads = headsOf(doc, keys);
  if (heads.length === 0) return doc;
  const gone = new Set(heads.map(({ segment }) => segment.key));
  return {
    ...doc,
    sets: doc.sets.map((set) => ({
      ...set,
      segments: set.segments.filter((s) => !(gone.has(s.key) && s.id === null)).map((s) => (gone.has(s.key) ? { ...s, removed: true } : s)),
    })),
  };
}

/** Bring back a deleted row. */
export function restoreRow(doc: DraftDoc, key: string): DraftDoc {
  const set = setOfRow(doc, key);
  if (!set) return doc;
  return { ...doc, sets: doc.sets.map((s) => (s.key === set.key ? { ...s, segments: s.segments.map((r) => (r.key === key ? { ...r, removed: false } : r)) } : s)) };
}
