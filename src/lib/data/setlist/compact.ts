/**
 * The compact setlist (architecture 2.10 `compact`; wireframe "LevelCompact"; HSA-251, HSA-295):
 * the shape of a show in lists and search results. Songs only, as people cite a setlist. Pure
 * functions: no database, no React.
 *
 * - **Once per run.** A run is a stretch of rows joined by "runs into" (`runs`). A song shows once
 *   in each run, at its first counted segment there; its later segments in the run fold into it.
 *   "Peggy-O › Dire Wolf" stands for "Peggy-O > Dire Wolf > Peggy-O > Dire Wolf". A song played
 *   again in a later run shows again.
 * - **"›" comes from the song's last segment in the run.** The song runs into the next song only
 *   when its last segment there runs into the next row. The last song of a run never has the mark:
 *   nothing it runs into shows after it.
 * - The songs are the rows the song numbers count (`numbers.ts`, on the counting module's marks).
 *   Talk, a recording played, a work of a kind that does not count and a soundcheck stay out.
 * - Fragments and aborted songs do not show in the line. They are named after it, as the summary
 *   names them ("a fragment of Heart Of Glass").
 */
import type { PublicSegment, PublicSet } from "@/lib/data/public/show-types";
import { publicHref } from "@/lib/record-links";
import { titleOf } from "@/lib/shows/setlist";
import { fragmentEntry, numberSongs, type FragmentEntry, type SongNumber } from "./numbers";
import { runs } from "./runs";

export interface CompactSong {
  /** The song's first segment in its run. */
  id: number;
  title: string;
  /** The song page, when the work is public and has a slug. */
  href: string | null;
  /** It runs into the next song of the line. */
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

/** The songs of one run, each once, in the order of their first segment. */
function songsOfRun(run: readonly PublicSegment[], numbers: Map<number, SongNumber>): CompactSong[] {
  const bySong = new Map<number, CompactSong>();
  for (const segment of run) {
    const number = numbers.get(segment.id)?.number;
    if (number === null || number === undefined) continue;
    const song = bySong.get(number) ?? { id: segment.id, title: titleOf(segment), href: publicHref("Work", segment.workSlug), joinsNext: false };
    // The last segment of the song in the run says whether it runs on.
    song.joinsNext = segment.joinsNext;
    bySong.set(number, song);
  }
  const songs = [...bySong.values()];
  const last = songs.at(-1);
  if (last) last.joinsNext = false;
  return songs;
}

/** The compact setlist of a show: one line of songs per set, and the fragments. */
export function compactSetlist(sets: PublicSet[]): CompactSetlist {
  const numbers = numberSongs(sets);
  const fragments = sets.flatMap((set) => set.segments.filter((segment) => numbers.get(segment.id)?.fragment).map(fragmentEntry));
  const out: CompactSet[] = [];
  for (const set of sets) {
    const songs = runs(set.segments).flatMap((run) => songsOfRun(run, numbers));
    if (songs.length > 0) out.push({ id: set.id, label: set.label, band: set.band, songs });
  }
  return { sets: out, fragments };
}
