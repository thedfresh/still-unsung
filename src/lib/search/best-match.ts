/**
 * The best match of a search (HSA-678): the one record whose shows the results page lists under
 * the records found. Pure: no database, no React. The page reads the counts from the counting
 * module and passes them in; this file only picks.
 *
 * The rule, in order:
 * 1. Only a place, a band, a person or a song with at least one show can be the best match. An
 *    event is listed with its own shows, so it is never the best match.
 * 2. A whole-name match wins over the start of a name, and the start of a name over a match inside it.
 * 3. Then the record with the most shows.
 * 4. A tie: a place, then a band, then a person, then a song; then the name sort (`compareNames`).
 */
import { compareNames } from "@/lib/order/names";

/** The kinds of record that can be the best match. */
export type BestMatchKind = "place" | "band" | "person" | "work";

/** One record a search found, as the rule reads it. */
export interface MatchCandidate {
  kind: BestMatchKind;
  /** The record's name, as the page shows it. */
  label: string;
  /** 0: the whole name; 1: the start of a name; 2: inside a name (`NameHit.rank`). */
  rank: 0 | 1 | 2;
  /** The record's shows, by the counting module. */
  shows: number;
}

/** The order of the kinds in a tie. */
export const BEST_MATCH_KINDS: readonly BestMatchKind[] = ["place", "band", "person", "work"];

/** Negative when `a` is the better match. */
export function compareMatches(a: MatchCandidate, b: MatchCandidate): number {
  return a.rank - b.rank || b.shows - a.shows || BEST_MATCH_KINDS.indexOf(a.kind) - BEST_MATCH_KINDS.indexOf(b.kind) || compareNames(a.label, b.label);
}

/** The best match of the records found; null when none of them has a show. */
export function bestMatch<T extends MatchCandidate>(found: readonly T[]): T | null {
  const withShows = found.filter((one) => one.shows > 0 && BEST_MATCH_KINDS.includes(one.kind));
  return withShows.length === 0 ? null : withShows.reduce((best, one) => (compareMatches(one, best) < 0 ? one : best));
}
