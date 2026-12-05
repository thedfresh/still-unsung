/**
 * The words of the show page's Show view (HSA-325): the headings of its sections, and the lines of
 * the Stats and Stage talk sections. Pure: no database, no React.
 */

/** The plain headings of the sections after the setlist, in the order the page shows them. */
export const SHOW_SECTION_TITLES = {
  notes: "Notes",
  stats: "Stats",
  stageTalk: "Stage talk",
  whoPlayed: "Who played",
} as const;

/** The label of the songs that have their first counted play at this show, and are played again. */
export const FIRST_LABEL = "First documented performance";

/** The label of the songs that return after a gap of `BUSTOUT_GAP` shows or more. */
export const COMEBACK_LABEL = "Comeback";

/** The label of the songs whose one counted play is at this show: never "first" or "final". */
export const ONLY_LABEL = "Only documented performance";

/** The label of the songs that have their last counted play at this show, after earlier plays. */
export const FINAL_LABEL = "Final documented performance";

/** "(after 62 shows)" after the title of a comeback. */
export function comebackGapText(gap: number): string {
  return `after ${gap} ${gap === 1 ? "show" : "shows"}`;
}

/** The mark of a note's set, when the show has more than one set: "Set 2:". */
export function setNoteLead(setLabel: string): string {
  return `${setLabel}:`;
}

/**
 * The lead of one piece of stage talk, named by the songs next to it in its set: "Before A:",
 * "After A:" or "Between A and B:". A talk with no song beside it in its set names the set.
 */
export function talkLead(before: string | null, after: string | null, setLabel: string): string {
  if (before !== null && after !== null) return `Between ${before} and ${after}:`;
  if (after !== null) return `Before ${after}:`;
  if (before !== null) return `After ${before}:`;
  return `${setLabel}:`;
}

/** The note after a talk's lead when it comes from an interview. */
export function interviewNote(title: string): string {
  return `from the interview ${title}`;
}

/** The text of a footnote's number in the Notes section: "[1]". */
export function footnoteMark(number: number): string {
  return `[${number}]`;
}
