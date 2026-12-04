import { keyBetween } from "@/lib/sort-key";

/**
 * The pure part of the segment moves (architecture 3.1: `moveSegments`, `splitSet`, `joinSets`):
 * the new order of the sets, the sort keys of the moved segments. A move never changes a segue (`joinsNext`). No
 * database. The server builders read the rows and call these.
 */

export interface SegmentRow {
  id: number;
  setId: number;
  sortKey: string;
}

/** Where moved segments go: the end of a set, or next to a segment that stays. */
export type Destination = { setId: number; at: "end" } | { setId: number; at: "before" | "after"; target: number };

/** The segments of each set in reading order, by sort key and then by ID. */
export function orderBySet(rows: readonly SegmentRow[]): Map<number, SegmentRow[]> {
  const out = new Map<number, SegmentRow[]>();
  for (const row of [...rows].sort((a, b) => (a.sortKey < b.sortKey ? -1 : a.sortKey > b.sortKey ? 1 : a.id - b.id))) {
    out.set(row.setId, [...(out.get(row.setId) ?? []), row]);
  }
  return out;
}

export interface MovePlan {
  /** The segment IDs of each set after the move, in order. Only sets that the move touches. */
  order: Map<number, number[]>;
  /** The new set and sort key of each moved segment. */
  placed: Map<number, { setId: number; sortKey: string }>;
}

/**
 * Move segments to a place in a set. The moved segments keep their reading order. `sets` holds
 * every set the move touches: the sets the segments leave and the one they enter. Throws a plain
 * sentence when the move cannot be made.
 */
export function planMove(sets: ReadonlyMap<number, SegmentRow[]>, moving: readonly number[], to: Destination): MovePlan {
  const all = [...sets.values()].flat();
  const byId = new Map(all.map((row) => [row.id, row]));
  const unknown = moving.find((id) => !byId.has(id));
  if (unknown !== undefined) throw new Error(`Segment ${unknown} does not exist.`);
  if (!sets.has(to.setId)) throw new Error(`Set ${to.setId} is not in this show.`);
  if (to.at !== "end" && moving.includes(to.target)) throw new Error(`Segment ${to.target} is one of the moved segments: choose a place beside a segment that stays.`);
  const wanted = new Set(moving);
  // Reading order: the order the segments have now, set after set as the caller listed them.
  const block = all.filter((row) => wanted.has(row.id));
  const order = new Map<number, number[]>();
  for (const [setId, rows] of sets) order.set(setId, rows.filter((row) => !wanted.has(row.id)).map((row) => row.id));
  const target = order.get(to.setId)!;
  let at = target.length;
  if (to.at !== "end") {
    const near = target.indexOf(to.target);
    if (near < 0) throw new Error(`Segment ${to.target} is not in set ${to.setId}.`);
    at = to.at === "before" ? near : near + 1;
  }
  target.splice(at, 0, ...block.map((row) => row.id));
  const keys = new Map(all.map((row) => [row.id, row.sortKey]));
  const before = at > 0 ? (keys.get(target[at - 1]) ?? null) : null;
  const next = at + block.length < target.length ? (keys.get(target[at + block.length]) ?? null) : null;
  const placed = new Map<number, { setId: number; sortKey: string }>();
  let low = before;
  for (const row of block) {
    low = keyBetween(low, next);
    placed.set(row.id, { setId: to.setId, sortKey: low });
  }
  return { order, placed };
}
