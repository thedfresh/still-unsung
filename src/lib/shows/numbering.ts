/**
 * The counting rules for one show (data-model item 80; HSA-29) and the song numbers that follow
 * from them. Pure functions: no database, no React.
 *
 * - **One number per counted song.** A song counts once per show, however it is split: its
 *   later segments say "continued" and take no new number (Sugaree's four parts are one number).
 * - **Complete and partial count; fragments and aborted segments do not.** They get no number
 *   and are counted apart.
 * - **Never counted:** talk and interviews, a recording played on air (item 107), a work whose
 *   kind is not counted by default (item 94), and every segment of a set that never counts (a
 *   soundcheck, item 31).
 * - **A container** (a medley, a suite with its parts) takes no number; its parts are numbered.
 *
 * The Show view is inline and shows no numbers; the row views (Details, Sources) show them. The
 * summary's count is the same count.
 */
import type { PublicSegment, PublicSet } from "@/lib/data/public/show-types";
import { countsAsPerformance } from "@/lib/counting";

/**
 * Talk: a spoken segment with no work, or a spoken work whose kind is not counted by default (an
 * interview). Its summary goes to the Stage talk section, never into the setlist line.
 */
export function isTalk(segment: PublicSegment): boolean {
  if (segment.delivery !== "SPOKEN") return false;
  const noWork = segment.workId === null && segment.workTitle === null && !segment.workIsHidden;
  return noWork || !segment.workCounts;
}

/** A fragment or an aborted segment: never a song of the count. */
export function isFragment(segment: PublicSegment): boolean {
  return segment.extent === "FRAGMENT" || segment.extent === "ABORTED";
}

/** True when the segment could be a counted song: a performance of a counted kind, not talk. */
function isSongLike(segment: PublicSegment): boolean {
  return !isTalk(segment) && countsAsPerformance(segment.delivery) && segment.workCounts && segment.children.length === 0;
}

export interface SongNumber {
  /** The song's number. A continued part has the number of the song it continues. Null for no number. */
  number: number | null;
  /** A later part of a song that already has its number. */
  continued: boolean;
  /** A fragment or an aborted segment of a counting set. */
  fragment: boolean;
}

/** The key that makes two segments one song: the public work, or the segment itself when no work is public. */
function songKey(segment: PublicSegment): string {
  return segment.workId !== null ? `work-${segment.workId}` : `segment-${segment.id}`;
}

/** The number of every segment of the show, by segment ID, in show order. */
export function numberSongs(sets: PublicSet[]): Map<number, SongNumber> {
  const out = new Map<number, SongNumber>();
  const seen = new Map<string, number>();
  const walk = (segments: PublicSegment[], counts: boolean) => {
    for (const segment of segments) {
      if (!counts || !isSongLike(segment)) {
        out.set(segment.id, { number: null, continued: false, fragment: false });
      } else if (isFragment(segment)) {
        out.set(segment.id, { number: null, continued: false, fragment: true });
      } else {
        const key = songKey(segment);
        const known = seen.get(key);
        if (known !== undefined) {
          out.set(segment.id, { number: known, continued: true, fragment: false });
        } else {
          seen.set(key, seen.size + 1);
          out.set(segment.id, { number: seen.size, continued: false, fragment: false });
        }
      }
      walk(segment.children, counts);
    }
  };
  for (const set of sets) walk(set.segments, set.counts);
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
  const numbers = numberSongs(sets);
  let songs = 0;
  const fragments: FragmentEntry[] = [];
  const walk = (segments: PublicSegment[]) => {
    for (const segment of segments) {
      const n = numbers.get(segment.id);
      if (n?.number !== null && n?.number !== undefined && !n.continued) songs += 1;
      if (n?.fragment) fragments.push({ title: segment.workTitle, aborted: segment.extent === "ABORTED" });
      walk(segment.children);
    }
  };
  for (const set of sets) walk(set.segments);
  return { songs, fragments };
}
