import { newKey, type DraftDoc, type DraftSegment, type DraftSet } from "./draft";
import { liveRows, segmentSpots } from "./draft-ops";
import type { Placement } from "./edit-edits";
import type { EditAttached, EditChoice } from "./edit-types";
import { planMove, stoppedSegues, type Destination as PlanDestination, type SegmentRow } from "@/lib/compound/moves";
import { nextSetTypeId, planBreak, planJoin } from "@/lib/compound/set-break";

export { nextSetTypeId };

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

/**
 * Move rows to a place in a set. The moved rows keep their order. Nothing moves when the place is a
 * moved row. The order and the segues come from the shared move plan (`planMove`,
 * `stoppedSegues`), the same one the server's move uses: a segue stays only between two rows
 * that still follow each other.
 */
export function relocate(doc: DraftDoc, keys: Iterable<string>, to: Destination): DraftDoc {
  const heads = headsOf(doc, keys);
  const toIndex = doc.sets.findIndex((s) => s.key === to.setKey);
  if (heads.length === 0 || toIndex < 0) return doc;
  // The stored sort keys of a draft are out of date (new rows have none, moved rows keep their old
  // key). The plan reads the draft's current order instead: a made-up key (never all zeros, so a row can go first) from each row's place in
  // its set. Deleted rows stay in the list, so they keep their place. The real keys come from
  // `assignKeys` when the draft saves.
  const all = doc.sets.flatMap((set, setId) => set.segments.map((segment, at) => ({ setId, segment, sortKey: String(at + 1).padStart(6, "0") })));
  const idOf = new Map(all.map((row, id) => [row.segment.key, id]));
  const rows = all.map((row, id): SegmentRow => ({ id, setId: row.setId, sortKey: row.sortKey, joinsNext: row.segment.values.joinsNext ? "RUNS_INTO" : "STOPS" }));
  const sets = new Map(doc.sets.map((_, setId) => [setId, rows.filter((row) => row.setId === setId)]));
  const place: PlanDestination = to.at.kind === "end" ? { setId: toIndex, at: "end" } : { setId: toIndex, at: to.at.kind, target: idOf.get(to.at.key) ?? -1 };
  let plan: ReturnType<typeof planMove>;
  try {
    plan = planMove(sets, heads.map((h) => idOf.get(h.segment.key)!), place);
  } catch {
    return doc;
  }
  const moving = new Set(heads.map((h) => h.segment.key));
  // Only live rows are neighbours for a segue: a deleted row stays in the order, but it is not
  // the row that follows. Before and after the move, the plan sees the live rows alone.
  const isLive = (id: number) => !all[id].segment.removed;
  const liveAfter = new Map([...plan.order].map(([setId, ids]) => [setId, ids.filter(isLive)]));
  const stopped = new Set(stoppedSegues(rows.filter((row) => isLive(row.id)), liveAfter));
  return {
    ...doc,
    sets: doc.sets.map((set, setId) => ({
      ...set,
      segments: (plan.order.get(setId) ?? []).map((id) => {
        const segment = all[id].segment;
        const placed = moving.has(segment.key) ? { ...segment, moved: true } : segment;
        return stopped.has(id) && !segment.removed ? { ...placed, values: { ...placed.values, joinsNext: false } } : placed;
      }),
    })),
  };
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
export const stepRow = (doc: DraftDoc, key: string, direction: -1 | 1): DraftDoc => stepRows(doc, [key], direction);

/**
 * Move the ticked rows one place. Ticked rows that touch in a set move as one block with a single
 * `relocate`, as the server's move does, so a segue inside the block stays. A block at the edge of
 * a set crosses the setbreak whole. A block that cannot move stays, and the rows behind it
 * keep their order.
 */
export function stepRows(doc: DraftDoc, keys: Iterable<string>, direction: -1 | 1): DraftDoc {
  const wanted = new Set(headsOf(doc, keys).map((h) => h.segment.key));
  const runs: string[][] = [];
  for (const set of doc.sets) {
    let run: string[] = [];
    for (const row of set.segments.filter(live)) {
      if (wanted.has(row.key)) run.push(row.key);
      else if (run.length > 0) {
        runs.push(run);
        run = [];
      }
    }
    if (run.length > 0) runs.push(run);
  }
  let next = doc;
  for (const run of direction === -1 ? runs : [...runs].reverse()) {
    const set = setOfRow(next, run[0]);
    if (!set) continue;
    const rows = liveRows(set.segments);
    const first = rows.findIndex((s) => s.key === run[0]);
    const last = first + run.length - 1;
    if (direction === -1 ? first > 0 : last < rows.length - 1) {
      const near = rows[direction === -1 ? first - 1 : last + 1];
      next = relocate(next, run, { setKey: set.key, at: { kind: direction === -1 ? "before" : "after", key: near.key } });
      continue;
    }
    const other = neighbourSet(next, set, direction);
    if (!other) continue;
    const head = other.segments.find(live);
    next = relocate(next, run, { setKey: other.key, at: direction === -1 || !head ? { kind: "end" } : { kind: "before", key: head.key } });
  }
  return next;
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


/**
 * A setbreak before a row: a new set follows its set, and this row and the rows after it go into
 * it. The set types come from `planBreak`, which the server's split uses too.
 */
export function breakBefore(doc: DraftDoc, key: string, setTypes: EditChoice[]): DraftDoc {
  const set = setOfRow(doc, key);
  if (!set || !canBreakBefore(doc, key)) return doc;
  const shown = liveSets(doc);
  const plan = planBreak(setTypes, shown.map((s) => s.setTypeId), shown.indexOf(set));
  const retyped = new Map([...plan.retyped].map(([index, typeId]) => [shown[index].key, typeId]));
  const { set: created, seq } = newSet(doc, plan.newTypeId);
  const after = set.segments.filter(live);
  const from = after.findIndex((s) => s.key === key);
  const at = doc.sets.indexOf(set) + 1;
  const sets = doc.sets.map((s) => (retyped.has(s.key) ? { ...s, setTypeId: retyped.get(s.key)! } : s));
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
 * above, in order, and the set is deleted. The set types come from `planJoin`.
 */
export function joinWithAbove(doc: DraftDoc, setKey: string, setTypes: EditChoice[] = []): DraftDoc {
  const set = doc.sets.find((s) => s.key === setKey);
  if (!set || !canJoinAbove(doc, setKey)) return doc;
  const shown = liveSets(doc);
  const index = shown.indexOf(set);
  const moved = relocate(doc, setRowKeys(doc, setKey), { setKey: shown[index - 1].key, at: { kind: "end" } });
  // The setbreak goes: the same rule as the server's join retypes the sets that are left.
  const plan = planJoin(setTypes, shown.map((s) => s.setTypeId), index);
  const retyped = new Map([...plan.retyped].map(([at, typeId]) => [shown[at].key, typeId]));
  const joined = removeSet(moved, setKey);
  return { ...joined, sets: joined.sets.map((s) => (retyped.has(s.key) ? { ...s, setTypeId: retyped.get(s.key)! } : s)) };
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
