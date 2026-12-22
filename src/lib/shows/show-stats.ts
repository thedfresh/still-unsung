/**
 * Firsts and lasts of the Complete view (HSA-568): the songs of the show with a count past the
 * user's thresholds (2026-12-16), in setlist order. The counts come from the counting module
 * (`playCounts`, through `showStats`); this file only lists the setlist's titles that have one. It
 * never decides a count. Pure: no database, no React.
 */
import type { PlayCount, PlayMark } from "@/lib/counting";
import type { SetlistSet } from "@/lib/shows/setlist";

/** The facts of one counted song, by the id of its first counted segment (`getPublicShowGaps`). */
export type SongFacts = { gap: number | null; mark: PlayMark; bustout: boolean; counts: PlayCount[] };

export interface StatSong {
  id: number;
  title: string;
  /** The doubt that it is this song, for the "?" mark; left out when it is certain. */
  doubt?: string;
  href: string | null;
  /** The counts of this play, in the counting module's order: the place among the plays, then a return. Never empty. */
  counts: PlayCount[];
}

/** The songs of the show with a count, each once, in setlist order. */
export type ShowStatLines = StatSong[];

/** The songs with a count, in setlist order. A song with none is left out. */
export function buildShowStats(sets: readonly SetlistSet[], facts: ReadonlyMap<number, SongFacts>): ShowStatLines {
  // Each title of the line is a song's segment; a fragment or talk has no title there.
  return sets
    .flatMap((set) => set.line.flatMap((entry) => entry.titles))
    .flatMap((item) => {
      const counts = facts.get(item.id)?.counts ?? [];
      return counts.length > 0 ? [{ id: item.id, title: item.title, ...(item.doubt && { doubt: item.doubt }), href: item.href, counts }] : [];
    });
}

/** Has the show anything to put in Firsts and lasts? */
export function hasShowStats(stats: ShowStatLines): boolean {
  return stats.length > 0;
}

/** The kinds of Firsts and lasts, one line each, in this order (direction C, HSA-572). `number` is a play of a rarely played song. */
export type StatKind = "only" | "first" | "last" | "number" | "return";
const KIND_ORDER: readonly StatKind[] = ["only", "first", "last", "number", "return"];

/** One line of Firsts and lasts: one kind, and each song with that count, in setlist order. */
export interface StatGroup {
  kind: StatKind;
  songs: { song: StatSong; count: PlayCount }[];
}

/** The songs of `stats` grouped by the kind of each count, in `KIND_ORDER`. A song with two counts is in two lines. */
export function groupShowStats(stats: ShowStatLines): StatGroup[] {
  return KIND_ORDER.flatMap((kind) => {
    const songs = stats.flatMap((song) => song.counts.filter((count) => count.kind === kind).map((count) => ({ song, count })));
    return songs.length > 0 ? [{ kind, songs }] : [];
  });
}
