/**
 * The words of the show page's Show view (HSA-325): the headings of its sections, and the lines of
 * the Stats and Stage talk sections. Pure: no database, no React.
 */
import { certaintyWords } from "./dates";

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

/** The visible mark of a stage talk in the Compact setlist, in its place. */
export const TALK_MARK = "talk";

/** What a screen reader hears for the talk mark: "stage talk 2, read it below". */
export function talkMarkLabel(number: number): string {
  return `stage talk ${number}, read it below`;
}

/** The words before a fragment's title in the Compact setlist and the Performance notes: "fragment of Test Song". */
export const FRAGMENT_OF = "fragment of";

/** The short word after a Compact title when only part of the song was performed. */
export const PARTIAL_WORD = "partial";

/** The screen reader's words for a singer whose entry names no public person. */
export const UNNAMED_SINGER = "a singer who is not named";

/** "sung by Jane Doe, John Roe" after a title that someone other than Hunter sang. Null names an unnamed singer. */
export function sungByText(names: readonly (string | null)[]): string {
  return `sung by ${names.map((name) => name ?? UNNAMED_SINGER).join(", ")}`;
}

/** The heading of the Compact view's cards of singers and guests. */
export const PERFORMANCE_NOTES_TITLE = "Performance notes";

/** The labels of a Performance notes card: the songs a person sang, played on, or the sets they played in. */
export const SANG_LABEL = "Sang";
export const PLAYED_ON_LABEL = "Played on";
export const PLAYED_IN_LABEL = "Played in";

/** The line under the Performance notes that explains the title colour. */
export const OTHER_SINGER_LINE = "Titles in color were sung by someone other than Robert Hunter.";

/** The label of a set when it has none: "Set". */
export function setLabelOf(label: string | null | undefined): string {
  return label || "Set";
}

/** The words after an aborted song's title in the Compact setlist: "Test Song, stopped". */
export const STOPPED_WORD = "stopped";

/** The lead of the Performance notes' line of songs that are not counted, before their titles. `stopped` of `count` were aborted. */
export function fragmentsLead(count: number, stopped = 0): string {
  if (stopped === 0) return count === 1 ? "A fragment or tease is not counted as a song:" : "Fragments and teases are not counted as songs:";
  if (stopped === count) return count === 1 ? "A song that was stopped is not counted as a song:" : "Songs that were stopped are not counted as songs:";
  return "Fragments, teases and songs that were stopped are not counted as songs:";
}

/** The lead of the Performance notes' line of songs sung by a singer who is not named. */
export const UNNAMED_SINGER_LEAD = "Sung by a singer who is not named:";

/** A person's part on a Performance notes card: "guest", "member", "guest, possible". No nested brackets. */
export function performerRole(role: "member" | "guest", certainty: string): string {
  const words = certaintyWords(certainty);
  return words ? `${role}, ${words}` : role;
}
