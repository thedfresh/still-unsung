/**
 * The place tree: the chain above a place, every place inside it, and the counts
 * rolled up. Pure: no database, relative imports only, so the save and the Node import can call it.
 * The one read of the whole tree is `tree` in `src/lib/data/places/`. No recursive SQL anywhere.
 */

/** The fields every walk needs: a place and the place it sits inside. */
export interface PlaceNode {
  id: number;
  parentId: number | null;
}

/** The whole tree, indexed three ways. Build it with `treeOf`. */
export interface PlaceTree<T extends PlaceNode = PlaceNode> {
  byId: ReadonlyMap<number, T>;
  /** The parent of each place, null at the top. */
  parents: ReadonlyMap<number, number | null>;
  /** The places directly inside each place. A place with none is not in the map. */
  children: ReadonlyMap<number, readonly number[]>;
}

/** Index the rows of every place. */
export function treeOf<T extends PlaceNode>(rows: readonly T[]): PlaceTree<T> {
  const children = new Map<number, number[]>();
  for (const row of rows) if (row.parentId !== null) children.set(row.parentId, [...(children.get(row.parentId) ?? []), row.id]);
  return {
    byId: new Map(rows.map((row) => [row.id, row])),
    parents: new Map(rows.map((row) => [row.id, row.parentId])),
    children,
  };
}

export interface PlaceChain {
  /** The places above the place, nearest first. The place itself is not in it. */
  ids: number[];
  /** The place the walk came back to, when the data holds a loop; else null. */
  loop: number | null;
}

/**
 * The places above a place, nearest first: venue → city → region → country. The walk stops at a
 * loop and returns the place it came back to, so a place that sits inside itself ends the walk.
 */
export function chainOf(parents: ReadonlyMap<number, number | null>, id: number): PlaceChain {
  const ids: number[] = [];
  for (let at = parents.get(id) ?? null; at !== null; at = parents.get(at) ?? null) {
    if (at === id || ids.includes(at)) return { ids, loop: at };
    ids.push(at);
  }
  return { ids, loop: null };
}

/** Every place inside a place, at any depth, and the place itself. A loop stops at a place already seen. */
export function insideOf(children: ReadonlyMap<number, readonly number[]>, id: number): number[] {
  const seen = new Set<number>();
  const pending = [id];
  for (let at = pending.pop(); at !== undefined; at = pending.pop()) {
    if (seen.has(at)) continue;
    seen.add(at);
    pending.push(...(children.get(at) ?? []));
  }
  return [...seen];
}

export interface PlaceCount {
  /** Shows attached to the place itself. */
  direct: number;
  /** Shows at the place and at every place inside it. */
  total: number;
}

/**
 * Each place's direct and total counts (HSA-185): the count of a place adds to the place and to
 * every place above it. `countsByPlace` gives the shows attached to each place; the counting rule
 * that made it decides which shows count. Every place in the tree has an entry.
 */
export function rollUp(countsByPlace: ReadonlyMap<number, number>, tree: Pick<PlaceTree, "parents">): Map<number, PlaceCount> {
  const out = new Map<number, PlaceCount>([...tree.parents.keys()].map((id) => [id, { direct: 0, total: 0 }]));
  for (const [id, n] of countsByPlace) {
    const own = out.get(id);
    if (!own) continue;
    own.direct += n;
    own.total += n;
    for (const above of chainOf(tree.parents, id).ids) {
      const row = out.get(above);
      if (row) row.total += n;
    }
  }
  return out;
}

/** The first and the last show at a place and inside it, with their places in the show order (for a sort). */
export interface PlaceSpan {
  first: number;
  last: number;
  firstAt: number;
  lastAt: number;
}

/**
 * The first and the last show at each place, rolled up like `rollUp`: a show at a place is a show
 * of every place above it too (HSA-489). `shows` are in the show order; `at` is a show's place in it.
 * A place with no show inside it has no entry.
 */
export function spansOf(shows: readonly { showId: number; placeId: number }[], tree: Pick<PlaceTree, "parents">): Map<number, PlaceSpan> {
  const out = new Map<number, PlaceSpan>();
  shows.forEach(({ showId, placeId }, at) => {
    if (!tree.parents.has(placeId)) return;
    for (const id of [placeId, ...chainOf(tree.parents, placeId).ids]) {
      const span = out.get(id);
      if (span) Object.assign(span, { last: showId, lastAt: at });
      else out.set(id, { first: showId, last: showId, firstAt: at, lastAt: at });
    }
  });
  return out;
}
