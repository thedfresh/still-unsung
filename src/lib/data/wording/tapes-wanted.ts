/**
 * The words of the tapes page, "Tapes we're looking for" (HSA-627). Pure: no database, no React.
 * The two lists are the rule's (`src/lib/shows/tapes-wanted.ts`).
 */

/** The page's title, as the plan log names it. */
export const TAPES_WANTED_TITLE = "Tapes we're looking for";

/** The page's description for search engines and shared links. */
export const TAPES_WANTED_DESCRIPTION = "Robert Hunter shows with a known setlist or date but no recording we know of. Do you have a tape of one?";

/** "1 show", "114 shows". */
function shows(count: number): string {
  return `${count} ${count === 1 ? "show" : "shows"}`;
}

/** The count line above the list: "114 shows have a known setlist but no recording we know of." */
export function tapesCountWords(list: "setlist" | "dated", count: number): { count: string; rest: string } {
  const verb = count === 1 ? "has" : "have";
  return { count: shows(count), rest: `${verb} ${list === "dated" ? "a date" : "a known setlist"} but no recording we know of.` };
}

/** The toggle's link to the other list, with that list's count. */
export function tapesToggleWords(to: "setlist" | "dated", count: number): string {
  return to === "dated" ? `See all ${shows(count)} without a recording` : `See only the ${shows(count)} with a known setlist`;
}

/** The setlist cell of a row: "11 songs", "No songs" for a setlist of only a reading or talk, or "No setlist known". */
export function tapesSetlistWords(hasSetlist: boolean, songs: number): string {
  if (!hasSetlist) return "No setlist known";
  if (songs === 0) return "No songs";
  return `${songs} ${songs === 1 ? "song" : "songs"}`;
}

/** The heading of the page's top section (HSA-646; plan log, 2026-12-27): the shows the curator marked "A tape is known to exist". */
export const TAPES_KNOWN_HEADING = "Tapes we know exist";

/** The words of the top section's count: "1 show", "3 shows". */
export const tapesKnownCountWords = (count: number): string => shows(count);

/** The show editor's checkbox for the mark (HSA-646). */
export const TAPE_KNOWN_LABEL = "A tape is known to exist";

/** The empty list. */
export const TAPES_NONE = "No show is on this list now.";
