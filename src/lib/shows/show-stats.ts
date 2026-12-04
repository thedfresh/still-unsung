/**
 * The Stats section of the Show view (HSA-325): the songs that have their first documented
 * performance at this show, and the songs that come back after a long gap. Both flags come from
 * the counting module's `showStats`; this file only picks the setlist's rows that carry them.
 * Pure: no database, no React.
 */
import type { SetlistSet } from "@/lib/shows/setlist";

/** The facts of one counted song, by the id of its first counted segment (`getPublicShowGaps`). */
export type SongFacts = { gap: number | null; debut: boolean; bustout: boolean };

export interface StatSong {
  id: number;
  title: string;
  href: string | null;
}

export interface ShowStatLines {
  debuts: StatSong[];
  /** The gap is the number of counted shows since the previous play; it is 50 or more. */
  comebacks: (StatSong & { gap: number })[];
}

/** The debuts and comebacks of the show's songs, each in setlist order. */
export function buildShowStats(sets: readonly SetlistSet[], facts: ReadonlyMap<number, SongFacts>): ShowStatLines {
  const out: ShowStatLines = { debuts: [], comebacks: [] };
  for (const item of sets.flatMap((set) => set.items)) {
    const fact = facts.get(item.id);
    if (!fact || item.kind !== "song") continue;
    const song = { id: item.id, title: item.title, href: item.href };
    if (fact.debut) out.debuts.push(song);
    else if (fact.bustout && fact.gap !== null) out.comebacks.push({ ...song, gap: fact.gap });
  }
  return out;
}

/** Has the show anything to put in the Stats section? */
export function hasShowStats(stats: ShowStatLines): boolean {
  return stats.debuts.length > 0 || stats.comebacks.length > 0;
}
