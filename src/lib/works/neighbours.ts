/**
 * The song before and the song after a performance (A3.3). The gap since the last one is the
 * counting module's (`workPlays`). Pure functions: no database, no React.
 */
import { isShown, type Shown } from "@/lib/data/visibility";
import { publicHref } from "@/lib/record-links";

/** One segment of a show, as the read layer gives it: order, flag and work. */
export interface OrderSegment {
  id: number;
  setId: number;
  /** Rows come sorted by set, then by `sortKey` (byte order, as the database stores it). */
  sortKey: string;
  workId: number | null;
  entity: Shown["entity"];
  set: { showId: number; position: number };
  work: { title: string; slug: string | null; entity: Shown["entity"] } | null;
}

/** A song next to a performance: its title, and its page when it has one. */
export interface Neighbour {
  title: string;
  href: string | null;
}

export interface Neighbours {
  before: Neighbour | null;
  after: Neighbour | null;
}

interface Leaf {
  workId: number;
  title: string;
  href: string | null;
}

function leafOf(row: OrderSegment): Leaf | null {
  if (row.workId === null || row.work === null) return null;
  if (!isShown(row.work)) return { workId: row.workId, title: "Title not public", href: null };
  return { workId: row.workId, title: row.work.title, href: publicHref("Work", row.work.slug) };
}

/**
 * The songs of one show in reading order: sets by position, then each segment by its stored
 * order (a set is a flat list, item 148). Private segments drop out. `range` gives, for each
 * segment, the songs it covers.
 */
function readShow(rows: OrderSegment[]): { leaves: Leaf[]; range: Map<number, [number, number]> } {
  const leaves: Leaf[] = [];
  const range = new Map<number, [number, number]>();
  const sets = [...new Set(rows.map((row) => row.setId))].sort((a, b) => {
    const pa = rows.find((row) => row.setId === a)?.set.position ?? 0;
    const pb = rows.find((row) => row.setId === b)?.set.position ?? 0;
    return pa - pb || a - b;
  });
  for (const setId of sets) {
    for (const row of rows.filter((one) => one.setId === setId && isShown(one))) {
      const start = leaves.length;
      const leaf = leafOf(row);
      if (leaf) leaves.push(leaf);
      range.set(row.id, [start, leaves.length]);
    }
  }
  return { leaves, range };
}

/**
 * The song before and after each performance, by segment ID. A neighbour is the nearest song of
 * another work in the same show, across sets: a reprise of the same song is skipped. Talk and
 * segments with no work are skipped. A song whose work is not public shows as "Title not public".
 */
export function neighboursOf(rows: OrderSegment[], targets: { showId: number; segmentId: number; workId: number }[]): Map<number, Neighbours> {
  const byShow = new Map<number, OrderSegment[]>();
  for (const row of rows) byShow.set(row.set.showId, [...(byShow.get(row.set.showId) ?? []), row]);
  const out = new Map<number, Neighbours>();
  for (const target of targets) {
    const { leaves, range } = readShow(byShow.get(target.showId) ?? []);
    const span = range.get(target.segmentId);
    if (!span) {
      out.set(target.segmentId, { before: null, after: null });
      continue;
    }
    const other = (leaf: Leaf | undefined) => leaf !== undefined && leaf.workId !== target.workId;
    let before: Leaf | undefined;
    for (let i = span[0] - 1; i >= 0 && !before; i -= 1) if (other(leaves[i])) before = leaves[i];
    let after: Leaf | undefined;
    for (let i = span[1]; i < leaves.length && !after; i += 1) if (other(leaves[i])) after = leaves[i];
    const plain = (leaf: Leaf | undefined): Neighbour | null => (leaf ? { title: leaf.title, href: leaf.href } : null);
    out.set(target.segmentId, { before: plain(before), after: plain(after) });
  }
  return out;
}
