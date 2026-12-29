/**
 * The words of the tapes page, "Hunter on tape" (HSA-666). Pure: no database, no React. The
 * three views are the rule's (`src/lib/shows/tapes-wanted.ts`).
 */

/** The page's title (plan log, 2026-12-29). */
export const TAPES_TITLE = "Hunter on tape";

/** The page's description for search engines, shared links and `llms.txt`. */
export const TAPES_DESCRIPTION = "Robert Hunter's shows on tape: each recording we know of, with its type, its link and its taper, and the shows with no recording we know of. Do you have a tape of one?";

/** The label of each view's tab, in the words of the plan log. */
export const TAPES_VIEW_LABELS = {
  recordings: "Recordings",
  setlist: "Setlist, no recording",
  none: "No setlist or recording",
} as const;

/** "1 show", "114 shows". */
function shows(count: number): string {
  return `${count} ${count === 1 ? "show" : "shows"}`;
}

/** The words of a count of shows: "1 show", "3 shows". */
export const tapesShowCount = (count: number): string => shows(count);

/** The hidden word after a tab's count, for a screen reader: "Recordings 407 shows". */
export const tapesTabCountEnd = (count: number): string => (count === 1 ? " show" : " shows");

/** The line under the tabs: what the view lists. */
export const TAPES_VIEW_LINES = {
  recordings: "The shows with a recording we know of, and each recording.",
  setlist: "The shows with a known setlist but no recording we know of.",
  none: "The shows with no known setlist and no recording we know of.",
} as const;

/** The setlist cell of a row: "11 songs", "No songs" for a setlist of only a reading or talk, or "No setlist known". */
export function tapesSetlistWords(hasSetlist: boolean, songs: number): string {
  if (!hasSetlist) return "No setlist known";
  if (songs === 0) return "No songs";
  return `${songs} ${songs === 1 ? "song" : "songs"}`;
}

/** The count cell of a row in the Recordings view: "1 recording", "2 recordings". */
export const tapesRecordingCount = (count: number): string => `${count} ${count === 1 ? "recording" : "recordings"}`;

/** A recording with no public link (HSA-666). */
export const NO_PUBLIC_LINK = "No public link yet";

/** The heading of the setlist view's top section (HSA-646; plan log, 2026-12-27): the shows the curator marked "A tape is known to exist". */
export const TAPES_KNOWN_HEADING = "Tapes we know exist";

/** The show editor's checkbox for the mark (HSA-646). */
export const TAPE_KNOWN_LABEL = "A tape is known to exist";

/** The links to each decade, above the years: "Decades". */
export const TAPES_DECADES_LABEL = "Decades";

/** A decade's link: "1970s". */
export const decadeWords = (decade: number): string => `${decade}s`;

/** The empty view. */
export const TAPES_NONE = "No show is in this view now.";
