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

/** What the rule reads of a show beside the curator's choice. */
export type TapeWantShowFacts = Omit<TapeWantFacts, "choice">;

/** The three choices, in the order the show editor offers them (HSA-628), with their words. */
export const TAPE_WANT_CHOICES: ReadonlyArray<readonly [TapeWantChoice, string]> = [
  ["AUTOMATIC", "Automatic"],
  ["ALWAYS", "Always list it"],
  ["NEVER", "Never list it"],
];

/** The words of a choice: "Always list it". */
export const tapeWantChoiceWords = (choice: TapeWantChoice): string => TAPE_WANT_CHOICES.find(([value]) => value === choice)?.[1] ?? choice;

/**
 * What the choice "Automatic" does now for one show, in words (HSA-628): whether the rule lists
 * it, in which list, and why. "Listed: a setlist and no recording."
 */
export function automaticWords(facts: TapeWantShowFacts): string {
  const show: TapeWantFacts = { ...facts, choice: "AUTOMATIC" };
  if (isTapeWanted("setlist", show)) return "Listed: a setlist and no recording.";
  if (isTapeWanted("dated", show)) return "Listed only with the dated shows: a year, but no setlist and no recording.";
  if (facts.hasRecording) return "Not listed: it has a recording.";
  return "Not listed: no setlist and no year.";
}
