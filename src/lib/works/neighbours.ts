/**
 * The song before and the song after a performance (A3.3). Pure functions: no database, no React.
 * Which segment is a song comes from the counting module (`songsInOrder`): only a counted public
 * segment stands next to another. Talk, a fragment, a container, a segment in a set that never
 * counts and a private segment are never a neighbour.
 */
import type { SongInOrder } from "@/lib/data/counting";
import { isShown, type Shown } from "@/lib/data/visibility";
import { publicHref } from "@/lib/record-links";

/** A work that can be a neighbour: its title, address and flag. */
export interface NeighbourWork {
  id: number;
  title: string;
  slug: string | null;
  entity: Shown["entity"];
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

function neighbourOf(workId: number, works: Map<number, NeighbourWork>): Neighbour | null {
  const work = works.get(workId);
  if (!work) return null;
  if (!isShown(work)) return { title: "Title not public", href: null };
  return { title: work.title, href: publicHref("Work", work.slug) };
}

/**
 * The song before and after each performance, by segment ID. `rows` are the counted segments of the
 * shows in reading order, with each target segment in its place. A neighbour is the nearest counted
 * song of another work in the same show, across sets: a reprise of the same song and a song with no
 * work are skipped. A song whose work is not public shows as "Title not public".
 */
export function neighboursOf(
  rows: SongInOrder[],
  works: Map<number, NeighbourWork>,
  targets: { showId: number; segmentId: number; workId: number }[],
): Map<number, Neighbours> {
  const byShow = new Map<number, SongInOrder[]>();
  for (const row of rows) byShow.set(row.showId, [...(byShow.get(row.showId) ?? []), row]);
  const out = new Map<number, Neighbours>();
  for (const target of targets) {
    const songs = byShow.get(target.showId) ?? [];
    const at = songs.findIndex((row) => row.id === target.segmentId);
    const other = (row: SongInOrder | undefined): row is SongInOrder & { workId: number } =>
      row !== undefined && row.counted && row.id !== target.segmentId && row.workId !== null && row.workId !== target.workId;
    if (at < 0) {
      out.set(target.segmentId, { before: null, after: null });
      continue;
    }
    const before = songs.slice(0, at).findLast(other);
    const after = songs.slice(at + 1).find(other);
    out.set(target.segmentId, {
      before: before ? neighbourOf(before.workId, works) : null,
      after: after ? neighbourOf(after.workId, works) : null,
    });
  }
  return out;
}
