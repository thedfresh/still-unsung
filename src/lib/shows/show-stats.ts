/**
 * The Stats section of the Show view (HSA-325, HSA-378): the songs whose play at this show is the
 * first, a comeback, the only or the final documented performance. The mark and the comeback flag
 * come from the counting module's `showStats` (`playMark`, `isBustout`); this file only groups the
 * setlist's rows by them. It never decides a mark. Pure: no database, no React.
 */
import type { PlayMark } from "@/lib/counting";
import type { SetlistSet } from "@/lib/shows/setlist";

/** The facts of one counted song, by the id of its first counted segment (`getPublicShowGaps`). */
export type SongFacts = { gap: number | null; mark: PlayMark; bustout: boolean };

export interface StatSong {
  id: number;
  title: string;
  href: string | null;
}

export interface ShowStatLines {
  /** The first play of a song played more than once. */
  firsts: StatSong[];
  /** The gap is the number of counted shows since the previous play; it is 50 or more. */
  comebacks: (StatSong & { gap: number })[];
  /** The one play of a song played once. */
  onlys: StatSong[];
  /** The last play of a song played more than once. It can also be a comeback. */
  finals: StatSong[];
}

const LIST_OF: Record<Exclude<PlayMark, null>, "firsts" | "onlys" | "finals"> = { first: "firsts", only: "onlys", final: "finals" };

/** The firsts, comebacks, onlys and finals of the show's songs, each in setlist order. */
export function buildShowStats(sets: readonly SetlistSet[], facts: ReadonlyMap<number, SongFacts>): ShowStatLines {
  const out: ShowStatLines = { firsts: [], comebacks: [], onlys: [], finals: [] };
  // Each title of the line is a song's segment; a fragment or talk has no title there.
  for (const item of sets.flatMap((set) => set.line.flatMap((entry) => entry.titles))) {
    const fact = facts.get(item.id);
    if (!fact) continue;
    const song = { id: item.id, title: item.title, href: item.href };
    if (fact.mark) out[LIST_OF[fact.mark]].push(song);
    if (fact.bustout && fact.gap !== null) out.comebacks.push({ ...song, gap: fact.gap });
  }
  return out;
}

/** Has the show anything to put in the Stats section? */
export function hasShowStats(stats: ShowStatLines): boolean {
  return stats.firsts.length + stats.comebacks.length + stats.onlys.length + stats.finals.length > 0;
}
