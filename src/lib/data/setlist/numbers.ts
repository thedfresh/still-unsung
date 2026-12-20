/**
 * The song numbers of one show (HSA-295), from the counting marks on the flat
 * rows (`PublicSegment.counting`, from the counting module's `countedIn`). This file decides
 * nothing about what counts: it only numbers. Pure functions: no database, no React.
 *
 * - **One number per counted song.** A song counts once per show, however it is split: its
 *   later segments say "continued" and take no new number (Sugaree's four parts are one number).
 * - **Only a public work keys the number.** A segment of a private work, or with no work, is its
 *   own song: two segments of one private work take two numbers.
 * - **A fragment or an aborted segment** takes no number; it is counted apart. A soundcheck
 *   segment takes no number and is not a fragment.
 * - **The number is not the row's place.** The admin's row number ("1", "1.1") counts every row;
 *   the song number counts songs only.
 *
 * The Show view is inline and shows no numbers; the row views (Details, Sources) show them. The
 * summary's count is the same count.
 */
import type { PublicSegment } from "@/lib/data/public/show-types";

/** What numbering reads of a segment: a page's full row, or a lean read of these fields alone (the tapes page's count, HSA-626). */
export type SongRow = Pick<PublicSegment, "id" | "workId" | "workTitle" | "counting">;

/** What numbering reads of a set: its flat rows, in stored order. */
type SetOfRows = { segments: readonly SongRow[] };

/**
 * Talk: a spoken segment with no work, or a spoken work whose kind is not counted by default (an
 * interview). Its summary goes to the Stage talk section, never into the setlist line. This is
 * where a segment shows, not whether it counts.
 */
export function isTalk(segment: PublicSegment): boolean {
  if (segment.delivery !== "SPOKEN") return false;
  const noWork = segment.workId === null && segment.workTitle === null && !segment.workIsHidden;
  return noWork || !segment.workCounts;
}

export interface SongNumber {
  /** The song's number. A continued part has the number of the song it continues. Null for no number. */
  number: number | null;
  /** A later part of a song that already has its number. */
  continued: boolean;
  /** A fragment or an aborted segment. */
  fragment: boolean;
}

/** The key that makes two segments one song: the public work, or the segment itself when no work is public. */
function songKey(segment: SongRow): string {
  return segment.workId !== null ? `work-${segment.workId}` : `segment-${segment.id}`;
}

const NONE: SongNumber = { number: null, continued: false, fragment: false };

/** The number of every segment of the show, by segment ID, in show order. */
export function numberSongs(sets: readonly SetOfRows[]): Map<number, SongNumber> {
  const out = new Map<number, SongNumber>();
  const seen = new Map<string, number>();
  for (const set of sets) {
    for (const segment of set.segments) {
      if (segment.counting === "fragment" || segment.counting === "aborted") {
        out.set(segment.id, { ...NONE, fragment: true });
      } else if (segment.counting !== "played") {
        out.set(segment.id, NONE);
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
    }
  }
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

/** A fragment entry for a segment numbered as a fragment. */
export function fragmentEntry(segment: SongRow): FragmentEntry {
  return { title: segment.workTitle, aborted: segment.counting === "aborted" };
}

/** The show's count: the counted songs, and each fragment or aborted segment in show order. */
export function countSongs(sets: readonly SetOfRows[]): SongCount {
  const numbers = numberSongs(sets);
  let songs = 0;
  const fragments: FragmentEntry[] = [];
  for (const set of sets) {
    for (const segment of set.segments) {
      const n = numbers.get(segment.id);
      if (n?.number !== null && n?.number !== undefined && !n.continued) songs += 1;
      if (n?.fragment) fragments.push(fragmentEntry(segment));
    }
  }
  return { songs, fragments };
}
