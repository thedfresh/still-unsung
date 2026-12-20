/**
 * "Tapes we're looking for" (HSA-626; plan log, 2026-12-20): which public shows the archive asks a
 * recording for. Pure functions: no database, no React. The reader
 * (`src/lib/data/public/tapes-wanted.ts`) gives the facts; the page, the admin and the agent server
 * read this one rule.
 *
 * - **The setlist list** (the page's default): a show with a setlist (`hasSetlist`) and no public
 *   recording.
 * - **The dated list** (the page's toggle): a show with a known year or a setlist, and no public
 *   recording. A show with a setlist is in it too, so the dated list holds the setlist list.
 * - **A manual choice wins over the rule**, a recording included: ALWAYS lists the show in both
 *   lists, NEVER in neither. The curator grooms manual choices by hand (plan log).
 */

/** The curator's choice for a show; a show with no stored choice is AUTOMATIC. The schema's `TapeWantChoice`. */
export type TapeWantChoice = "AUTOMATIC" | "ALWAYS" | "NEVER";

/** The two lists of the page: the default, and the toggle that adds the shows with a date. */
export type TapesList = "setlist" | "dated";

export const TAPES_LISTS: readonly TapesList[] = ["setlist", "dated"];

/** What the rule reads of one public show. */
export interface TapeWantFacts {
  choice: TapeWantChoice;
  /** A public segment in a public set (`hasSetlist`, `showsWithSetlist`). */
  hasSetlist: boolean;
  /** At least one public recording (`showsWithRecording`). */
  hasRecording: boolean;
  /** The show's year is known. */
  hasYear: boolean;
}

/** True when the show is on the list. */
export function isTapeWanted(list: TapesList, facts: TapeWantFacts): boolean {
  if (facts.choice === "ALWAYS") return true;
  if (facts.choice === "NEVER") return false;
  if (facts.hasRecording) return false;
  return list === "setlist" ? facts.hasSetlist : facts.hasSetlist || facts.hasYear;
}
