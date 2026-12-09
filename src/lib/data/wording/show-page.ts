/**
 * The words of the show page (HSA-325, HSA-383): the headings of its sections, the lines of the
 * Statistics and Stage talk sections, the cards' labels and empty lines, a recording type's name,
 * a person's part (`performerRole`) and words as heard. Pure: no database, no React.
 */
import { publicCertaintyWords } from "./dates";
import { instrumentsText } from "./people";

/** The plain headings of the sections after the setlist, in the order the page shows them. */
export const SHOW_SECTION_TITLES = {
  notes: "Show notes",
  stats: "Statistics",
  stageTalk: "Stage talk",
  whoPlayed: "Who played",
  recordings: "Recordings",
  sources: "Sources and credits",
  segments: "Every segment in order",
  claims: "The claims and where they come from",
} as const;

/** The column headings of the Complete view's segment table, one table per set (HSA-384). */
export const SEGMENT_COLUMNS = {
  number: "No.",
  what: "What",
  who: "Who and what",
  gap: "Gap",
  notes: "Notes",
} as const;

/**
 * The one short note on a page that shows counts or gaps of plays: they cover documented setlists
 * only (HSA-442). A page says it once, never on every row.
 */
export const SETLIST_COUNT_NOTE = "Counts and gaps cover only shows with a documented setlist, not every show.";

/** The Statistics card's label of the songs whose one play is at this show (a list: plural). */
export const ONLY_LIST_LABEL = "Only documented performances";

/** The Statistics card's label of the songs whose last play is at this show (a list: plural). */
export const FINAL_LIST_LABEL = "Last documented performances";

/** The Statistics card's line when the show has no first, comeback, only or last documented play. */
export const NO_STATS_LINE = "No first documented performances or comebacks at this show.";

/** The Sources and credits card's line when no public citation is on the show. */
export const NO_SOURCE_LINE = "No source is cited for this show yet.";

/** The Sources and credits card's link to the Sources view. */
export const SOURCES_VIEW_LINK = "Where each fact comes from";

/** The short link to the Sources view, at the end of the Sources line. */
export const FULL_SOURCES_LINK = "full sources ›";

/** What a screen reader hears after a link to another site. */
export const OUTSIDE_LINK_NOTE = "(opens another site)";

/** A contributor's credit on the Sources and credits card: "From Jane Doe". */
export function contributorCredit(name: string): string {
  return `From ${name}`;
}

const RECORDING_TYPE_NAMES: Record<string, string> = {
  AUD: "audience recording",
  SBD: "soundboard recording",
  FM: "FM broadcast recording",
  MATRIX: "matrix recording",
  VIDEO: "video recording",
};

/** The full name of a recording type, for a screen reader beside its badge: "AUD" is "audience recording". */
export function recordingTypeName(type: string): string {
  return RECORDING_TYPE_NAMES[type.trim().toUpperCase()] ?? `${type} recording`;
}

/**
 * Words as heard, in curly quotes once: quote marks the text already has at its ends are
 * replaced, never doubled.
 */
export function quotedWords(text: string): string {
  return `“${text.trim().replace(/^["“”]+/, "").replace(/["“”]+$/, "")}”`;
}

/** The label of the songs that have their first counted play at this show, and are played again. */
export const FIRST_LABEL = "First documented performance";

/** The label of the songs that return after a gap of `BUSTOUT_GAP` shows or more. */
export const COMEBACK_LABEL = "Comeback";

/** The label of the songs whose one counted play is at this show: never "first" or "final". */
export const ONLY_LABEL = "Only documented performance";

/** The label of the songs that have their last counted play at this show, after earlier plays. */
export const FINAL_LABEL = "Last documented performance";

/** "(after 62 shows)" after the title of a comeback. */
export function comebackGapText(gap: number): string {
  return `after ${gap} documented ${gap === 1 ? "setlist" : "setlists"}`;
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

/**
 * The note of who led a song (item 157): "Sung by Jane Doe." for one, "Lead vocals: Jane Doe, John
 * Roe." for two or more. Null names a singer who is not named. The show page and the song page
 * both use it, so a lead reads the same at segment and song level.
 */
export function leadVocalsNote(names: readonly (string | null)[]): string {
  if (names.length === 1) return names[0] ? `Sung by ${names[0]}.` : "Sung by another singer, who is not named.";
  return `Lead vocals: ${names.map((name) => name ?? "another singer, not named").join(", ")}.`;
}

/** The song page's fact of the work's default leads: "Usual singer" for one, "Usual lead vocals" for two or more. */
export function usualLeadsFact(names: readonly (string | null)[]): [label: string, value: string] {
  return [names.length === 1 ? "Usual singer" : "Usual lead vocals", names.map((name) => name ?? "not known").join(", ")];
}

/** The heading of the Compact view's cards of singers and guests. */
export const PERFORMANCE_NOTES_TITLE = "Performance notes";

/** The label of a Performance notes card: the songs a person sang. */
export const SANG_LABEL = "Sang";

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

/** A person's part on the Performance notes and Who played cards: "guest", "member", "absent", "guest, possible". No nested brackets. */
export function performerRole(role: "member" | "guest" | "absent", certainty: string): string {
  const words = publicCertaintyWords(certainty);
  return words ? `${role}, ${words}` : role;
}

/**
 * Where a guest played, when it is not the whole show: a set, a song or a stage talk. The doubt
 * is the place's own. A place with none has the doubt of the line.
 */
export interface GuestPlace {
  kind: "set" | "song" | "talk";
  label: string;
  certainty?: string;
}

/** The word before a doubtful claim: "possibly", or none when the claim is firm or probable. */
function doubtWord(certainty: string): string {
  return certainty === "POSSIBLE" || certainty === "UNKNOWN" ? "possibly" : "";
}

/** How doubtful a certainty is on a public page: 0 when firm or probable, 1 when possible, 2 when unknown. The one ranking of doubt. */
export const doubtRank = (certainty: string): number => ["POSSIBLE", "UNKNOWN"].indexOf(certainty) + 1;

/**
 * A guest's line on the show page, in two parts around the name (the name may be a link): "with"
 * and " on guitar, in Set 2". The places keep their order, the setlist order: "on Song A and
 * Song B, in Set 2". Doubt names only the doubtful places: "on Song A, and possibly on Song B".
 * A firm place after a doubtful one starts with "and", so the doubt word stops: "possibly in
 * Set 1, and on Song A". Stage talk is named once for each doubt.
 * When every place is doubtful, or the guest has no place, doubt comes first: "possibly with".
 * The one wording of a guest everywhere the page names one.
 */
export function guestLineParts(instruments: readonly string[], certainty: string, places: readonly GuestPlace[] = []): { lead: string; tail: string } {
  const on = instruments.length > 0 ? ` on ${instrumentsText(instruments)}` : "";
  const doubts = places.map((place) => place.certainty ?? certainty);
  const worst = doubts.reduce((one, other) => (doubtRank(other) > doubtRank(one) ? other : one), certainty);
  const firstDoubt = places.length === 0 || doubts.every((one) => doubtRank(one) > 0);
  const lead = `${firstDoubt && doubtWord(worst) ? `${doubtWord(worst)} ` : ""}with `;
  // Places next to each other, of one kind and one doubt, share a clause.
  const runs: { kind: GuestPlace["kind"]; doubt: string; labels: string[] }[] = [];
  places.forEach((place, index) => {
    const doubt = firstDoubt ? "" : doubtWord(doubts[index]);
    const last = runs[runs.length - 1];
    if (last && last.kind === place.kind && last.doubt === doubt) {
      if (!last.labels.includes(place.label)) last.labels.push(place.label);
    } else runs.push({ kind: place.kind, doubt, labels: [place.label] });
  });
  const seenTalk = new Set<string>();
  const kept = runs.filter((run) => run.kind !== "talk" || (!seenTalk.has(run.doubt) && seenTalk.add(run.doubt)));
  const where = kept
    .map((run, index) => {
      const words = run.kind === "talk" ? "in stage talk" : `${run.kind === "set" ? "in" : "on"} ${instrumentsText(run.labels)}`;
      const clause = run.doubt ? `${run.doubt} ${words}` : words;
      // "and" ends the doubt before a firm clause, and joins the last clause when the doubt changes.
      const changes = index > 0 && kept[index - 1].doubt !== run.doubt;
      return `${changes && (!run.doubt || index === kept.length - 1) ? ", and " : ", "}${clause}`;
    })
    .join("");
  return { lead, tail: `${on}${where}` };
}

/** A guest's whole line as one string: "with Jane Doe on guitar, in Set 2", "possibly with Jane Doe on guitar". */
export function guestLine(name: string, instruments: readonly string[], certainty: string, places: readonly GuestPlace[] = []): string {
  const { lead, tail } = guestLineParts(instruments, certainty, places);
  return `${lead}${name}${tail}`;
}

/** The Sources view's claim value when nothing is recorded: "Place: not known". */
export const CLAIM_NOT_KNOWN = "not known";

/** The label of a footnote for one lineup person on the Sources view: "Lineup: Jane Doe". */
export const lineupNoteLabel = (name: string): string => `Lineup: ${name}`;
