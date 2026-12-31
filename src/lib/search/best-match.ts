/**
 * The best match of a search (HSA-678): the one record whose shows the results page lists under
 * the records found. Pure: no database, no React. The page reads the counts from the counting
 * module and passes them in; this file only picks.
 *
 * The rule, in order:
 * 1. Only a place, a band, a person or a song with at least one show can be the best match. An
 *    event is listed with its own shows, so it is never the best match.
 * 2. How the text matches (`matchRank`): a whole public name; then a word of the name the page shows
 *    starts with the text; then the text is inside a word of it; then only another name matches.
 * 3. Then the record with the most shows.
 * 4. A tie: a place, then a band, then a person, then a song; then the name sort (`compareNames`).
 */
import { foldName } from "@/lib/fold-name";
import { compareNames } from "@/lib/order/names";

/** The kinds of record that can be the best match. */
export type BestMatchKind = "place" | "band" | "person" | "work";

/** 0: a whole public name; 1: a word of the shown name starts with the text; 2: inside a word of it; 3: only another name holds it. */
export type MatchRank = 0 | 1 | 2 | 3;

/** One record a search found, as the rule reads it. */
export interface MatchCandidate {
  kind: BestMatchKind;
  /** The record's name, as the page shows it. */
  label: string;
  /** How the searched text matches it. */
  rank: MatchRank;
  /** The record's shows, by the counting module. */
  shows: number;
}

/**
 * How a text matches a record: `whole` says that it is one whole public name of the record (a
 * venue's former name too). Any other match reads only `label`, the name the page shows, so a name
 * the page does not show never lifts a record. The names compare folded (`foldName`).
 */
export function matchRank(text: string, label: string, whole: boolean): MatchRank {
  if (whole) return 0;
  const typed = foldName(text);
  // A word starts after a space or a sign, but not after an apostrophe: "Lupo's" is one word.
  const starts = [...label.matchAll(/[\p{L}\p{N}][\p{L}\p{N}\p{M}'’]*/gu)].map((word) => word.index);
  if (starts.some((at) => foldName(label.slice(at)).startsWith(typed))) return 1;
  return foldName(label).includes(typed) ? 2 : 3;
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
