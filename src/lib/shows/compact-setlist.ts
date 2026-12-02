/**
 * The compact setlist (wireframe "LevelCompact", HSA-251): the shape of a show in lists and
 * search results. Songs only, as people cite a setlist. Pure functions: no database, no React.
 *
 * - The songs follow the show page's numbers, the counting facts of each segment (data-model item
 *   80, `numbering.ts`): a song shows once per show, at its first counted segment, and its later
 *   parts fold into it.
 * - Fragments and aborted songs do not show in the line. They are named after it, as the
 *   summary names them ("a fragment of Heart Of Glass").
 * - Talk, a recording played on air, a work of a kind that does not count and every set that
 *   never counts (a soundcheck) stay out.
 * - "›" marks a song that runs into the next one.
 */
import type { PublicSegment, PublicSet } from "@/lib/data/public/show-types";
import { publicHref } from "@/lib/record-links";
import { numberSongs, type FragmentEntry, type SongNumber } from "@/lib/shows/numbering";
import { titleOf } from "@/lib/shows/setlist";

export interface CompactSong {
  id: number;
  title: string;
  /** The song page, when the work is public and has a slug. */
  href: string | null;
  joinsNext: boolean;
}

export interface CompactSet {
  id: number;
  label: string;
  /** The band of the set, only when it differs from the show's band. */
  band: string | null;
  songs: CompactSong[];
}

export interface CompactSetlist {
  sets: CompactSet[];
  /** The fragments and aborted songs, in show order. */
  fragments: FragmentEntry[];
}

function collect(segments: PublicSegment[], numbers: Map<number, SongNumber>, songs: CompactSong[], fragments: FragmentEntry[]): void {
  for (const segment of segments) {
    const number = numbers.get(segment.id);
    if (number?.fragment) fragments.push({ title: segment.workTitle, aborted: segment.count.aborted });
    if (number && number.number !== null && !number.continued) {
      songs.push({ id: segment.id, title: titleOf(segment), href: publicHref("Work", segment.workSlug), joinsNext: segment.joinsNext });
    }
    if (segment.children.length > 0) {
      collect(segment.children, numbers, songs, fragments);
      // A container that runs into the next song: its last song carries the mark.
      const last = songs.at(-1);
      if (segment.joinsNext && last) last.joinsNext = true;
    }
  }
}

/** The compact setlist of a show: one line of songs per set, and the fragments. */
export function compactSetlist(sets: PublicSet[]): CompactSetlist {
  const numbers = numberSongs(sets);
  const fragments: FragmentEntry[] = [];
  const out: CompactSet[] = [];
  for (const set of sets) {
    const songs: CompactSong[] = [];
    collect(set.segments, numbers, songs, fragments);
    if (songs.length > 0) out.push({ id: set.id, label: set.label, band: set.band, songs });
  }
  // The last song of a set never runs into the next set's line.
  for (const set of out) {
    const last = set.songs.at(-1);
    if (last) last.joinsNext = false;
  }
  return { sets: out, fragments };
}
