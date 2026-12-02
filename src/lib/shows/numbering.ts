/**
 * The show page's song numbers and song count (data-model item 80), read from the counting facts
 * that each public segment carries (`PublicSegment.count`, from the counting module's
 * `segmentCounts`). The rules themselves live once, in the view `segment_facts`: one number per
 * counted song, however it is split; fragments and aborted segments counted apart; talk, a
 * recording played on air, a work of a kind that does not count, a container and every segment of
 * a set that never counts get no number. Pure functions: no database, no React.
 *
 * The Show view is inline and shows no numbers; the row views (Details, Sources) show them. The
 * summary's count is the same count.
 */
import type { SegmentCount } from "@/lib/data/counting";
import type { PublicSegment, PublicSet } from "@/lib/data/public/show-types";

/**
 * Talk: a spoken segment with no work, or a spoken work whose kind is not counted by default (an
 * interview). Its summary goes to the Stage talk section, never into the setlist line.
 */
export function isTalk(segment: PublicSegment): boolean {
  return segment.count.talk;
}

export type SongNumber = Pick<SegmentCount, "number" | "continued" | "fragment">;

/** The number of every segment of the show, by segment ID. */
export function numberSongs(sets: PublicSet[]): Map<number, SongNumber> {
  const out = new Map<number, SongNumber>();
  const walk = (segments: PublicSegment[]) => {
    for (const segment of segments) {
      out.set(segment.id, segment.count);
      walk(segment.children);
    }
  };
  for (const set of sets) walk(set.segments);
  return out;
}

export interface FragmentEntry {
  /** The work's title; null when it has no public work. */
  title: string | null;
  aborted: boolean;
}

export interface SongCount {
  songs: number;
  fragments: FragmentEntry[];
}

/** The show's count: the counted songs, and each fragment or aborted segment in show order. */
export function countSongs(sets: PublicSet[]): SongCount {
  let songs = 0;
  const fragments: FragmentEntry[] = [];
  const walk = (segments: PublicSegment[]) => {
    for (const segment of segments) {
      const n = segment.count;
      if (n.number !== null && !n.continued) songs += 1;
      if (n.fragment) fragments.push({ title: segment.workTitle, aborted: n.aborted });
      walk(segment.children);
    }
  };
  for (const set of sets) walk(set.segments);
  return { songs, fragments };
}
