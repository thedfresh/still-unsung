/**
 * The words of the show page (HSA-325, HSA-383): the headings of its sections, the lines of the
 * Statistics and Stage talk sections, the cards' labels and empty lines, a recording type's name,
 * a person's part (`performerRole`) and words as heard. Pure: no database, no React.
 */
import { publicCertaintyWords } from "./dates";
import { joinWords } from "./shows";
import { instrumentsText } from "./people";
import type { PlayCount } from "@/lib/counting";

/** The plain headings of the show page's sections. */
export const SHOW_SECTION_TITLES = {
  setlist: "Setlist",
  about: "About this show",
  moreShows: "More shows",
  notes: "Show notes",
  firstsAndLasts: "Firsts and lasts",
  stageTalk: "Stage talk",
  whoPlayed: "Who played",
  onStage: "On stage",
  journal: "Hunter's journal",
  recordings: "Recordings",
  sources: "Sources and credits",
  /** The Complete view's Sources box (HSA-634). */
  sourcesBox: "Sources",
  segments: "Every segment in order",
  claims: "The claims and where they come from",
} as const;

/** The column headings of the Verbose view's segment table, one table per set (HSA-384). */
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

/** An ordinal number in figures: "2nd", "3rd", "11th", "21st". */
export function ordinalFigure(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const end = teen ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
  return `${n}${end}`;
}

/**
 * One count of a play in Firsts and lasts (HSA-568), worded as "known": "first known performance",
 * "2nd known performance", "first in 112 known setlists". The count is the counting module's.
 */
export function playCountText(count: PlayCount): string {
  switch (count.kind) {
    case "only":
      return "only known performance";
    case "first":
      return "first known performance";
    case "last":
      return "last known performance";
    case "number":
      return `${ordinalFigure(count.number)} known performance`;
    case "return":
      return `first in ${count.gap} known setlists`;
  }
}

/**
 * The label of one line of Firsts and lasts (direction C, HSA-572), by the kind of count and the
 * number of songs on the line: "Last known performances", "Rarely played", "Back after a long gap".
 */
export function statKindLabel(kind: PlayCount["kind"], songs: number): string {
  const plural = songs > 1 ? "s" : "";
  switch (kind) {
    case "only":
      return `Only known performance${plural}`;
    case "first":
      return `First known performance${plural}`;
    case "last":
      return `Last known performance${plural}`;
    case "number":
      return "Rarely played";
    case "return":
      return "Back after a long gap";
  }
}

/** The words in brackets after a title on a "Rarely played" or "Back after a long gap" line: "2nd known", "first in 112 known setlists". Null for the other kinds. */
export function statCountAside(count: PlayCount): string | null {
  if (count.kind === "number") return `${ordinalFigure(count.number)} known`;
  if (count.kind === "return") return playCountText(count);
  return null;
}

/** The lead of a talk's entry in Stage talk (HSA-568): "Before Song A", "After Song A", or the set's name with no song beside it. */
export function talkLead(before: string | null, after: string | null, setLabel: string): string {
  // Talk often introduces the next song, so the next song names it first.
  if (after !== null) return `Before ${after}`;
  if (before !== null) return `After ${before}`;
  return setLabel || "Main set";
}

/** The small headings of More shows (HSA-568): the other shows of the date, of the place and of the band. */
export const MORE_SHOWS_WORDS = {
  sameDate: "Same date",
  /** "1 show at Lyric Theatre", "12 shows at Keystone". */
  atPlace: (count: number, place: string) => `${count} ${count === 1 ? "show" : "shows"} at ${place}`,
  /** "All 557 Robert Hunter shows". */
  byBand: (count: number, band: string) => `All ${count} ${band} ${count === 1 ? "show" : "shows"}`,
} as const;

/**
 * The one sentence of a show with no setlist (HSA-567). The page says it once, then links to the
 * shows near it (`NEARBY_LEAD`).
 */
export const NO_SETLIST_LINE = "No setlist is known for this show.";

/** The Sources and credits card's link to the Sources view. */
export const SOURCES_VIEW_LINK = "Where each fact comes from";

/** The short link to the Sources view, at the end of the Sources line. */
export const FULL_SOURCES_LINK = "full sources ›";

/** A recording's taper after its links: "taped by Jane Doe". */
export function tapedByText(taper: string): string {
  return `taped by ${taper}`;
}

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

/** A recording as a source, by whether it has a public link to hear or watch it. */
export function recordingCredit(linked: boolean): string {
  return linked ? "Circulating recording" : "Uncirculated recording";
}

/** The full name of a recording type, for a screen reader beside its badge: "AUD" is "audience recording". */
export function recordingTypeName(type: string): string {
  return RECORDING_TYPE_NAMES[type.trim().toUpperCase()] ?? `${type} recording`;
}

/** A curator's direction at the start of words as heard: "[laughing] ". A doubtful or lost word ("[?]", "[Jane?]", "[unintelligible]") is part of the words, and "[…](…)" is a link. */
const OPENING_DIRECTION = /^(\[(?!unintelligible|inaudible)[^[\]?*]+\])(?!\()\s*/i;

/**
 * Words as heard, in curly quotes once: quote marks the text already has at its ends are
 * replaced, never doubled. A direction at the start is not said aloud, so it stands before the
 * quote, in italics (Markdown): "*[laughing]* “Hello”".
 */
export function quotedWords(text: string): string {
  return heardWords(text, true);
}

/** Words as heard after their speaker's name, which already says that they are speech: as `quotedWords`, with no quote marks. */
export function attributedWords(text: string): string {
  return heardWords(text, false);
}

function heardWords(text: string, quoted: boolean): string {
  const trimmed = text.trim();
  // With no quote marks of our own, only one pair around the whole text goes: a quoted title inside the words keeps both its marks.
  const words = quoted ? trimmed.replace(/^["“”]+/, "").replace(/["“”]+$/, "") : (/^["“]([^"“”]*)["”]$/.exec(trimmed)?.[1] ?? trimmed);
  const direction = OPENING_DIRECTION.exec(words);
  if (!direction) return quoted ? `“${words}”` : words;
  const said = words.slice(direction[0].length);
  return said ? `*${direction[1]}* ${heardWords(said, quoted)}` : `*${direction[1]}*`;
}

/** The words before a fragment's title inside an exchange in Stage talk: "Hunter sings a fragment of", or with no one named "A fragment of". */
export function talkFragmentLead(names: string[], delivery: string | null): string {
  if (delivery === "PLAYED") return "An instrumental fragment of";
  if (names.length === 0) return "A fragment of";
  const verb = delivery === "SPOKEN" ? "recite" : "sing";
  return `${joinWords(names)} ${verb}${names.length === 1 ? "s" : ""} a fragment of`;
}

/** The label of the songs that have their first counted play at this show, and are played again. */
export const FIRST_LABEL = "First documented performance";

/** The label of the songs whose one counted play is at this show: never "first" or "final". */
export const ONLY_LABEL = "Only documented performance";

/** The label of the songs that have their last counted play at this show, after earlier plays. */
export const FINAL_LABEL = "Last documented performance";

/**
 * The line at the end of Stage talk when the Complete view leaves talk out (item 216): the words
 * before the link, the link's text, then the words after it. "All the stage talk of this show is
 * in the Verbose view."
 */
export const MORE_TALK_WORDS = { before: "All the stage talk of this show is in the", link: "Verbose view", after: "." } as const;

/** The note after a talk's lead when it comes from an interview. */
export function interviewNote(title: string): string {
  return `from the interview ${title}`;
}

/** The words before a fragment's title in the Complete setlist and the Performance notes: "fragment of Test Song". */
export const FRAGMENT_OF = "fragment of";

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

/** The lead of the songs a person sang, on the person's line in On stage: "sang". */
export const SANG_LABEL = "sang";

/** The words for a set whose label is empty (the plain set), where a sentence needs a name: "Set". */
export function setLabelOf(label: string | null | undefined): string {
  return label || "Set";
}

/** The words after an aborted song's title in the Complete setlist: "Test Song, stopped". */
export const STOPPED_WORD = "stopped";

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

/** Where a fragment sits beside the line piece whose note names it (HSA-491). */
export type FragmentPlace = "inside" | "before" | "after";

const FRAGMENT_LEADS: Record<FragmentPlace, string> = { inside: "Contains", before: "Preceded by", after: "Followed by" };

/**
 * The noun for fragments by how they were delivered: "a tease" (played), "an a cappella
 * fragment", "a spoken fragment", else "a fragment"; plural for more than one.
 */
function fragmentNoun(delivery: string | null, many: boolean): string {
  switch (delivery) {
    case "PLAYED":
      return many ? "teases" : "a tease";
    case "SUNG_A_CAPPELLA":
      return many ? "a cappella fragments" : "an a cappella fragment";
    case "SPOKEN":
      return many ? "spoken fragments" : "a spoken fragment";
    default:
      return many ? "fragments" : "a fragment";
  }
}

/**
 * A Complete setlist note for the fragments beside a piece: "Contains a fragment of X",
 * "Preceded by a tease of X", "Followed by fragments of X and Y". Never "comes out of": that
 * says a melodic segue (user, 2026-12-12). `delivery` is the one delivery all share, else null.
 */
export function fragmentNote(place: FragmentPlace, titles: readonly string[], delivery: string | null): string {
  const names = [...new Set(titles)];
  return `${FRAGMENT_LEADS[place]} ${fragmentNoun(delivery, titles.length > 1)} of ${joinWords(names)}`;
}

/** A Complete setlist note for the works a song quotes (HSA-579): "Quotes X", "Quotes X and Y (possible)". Each name carries its own doubt. */
export function quoteNote(names: readonly string[]): string {
  return `Quotes ${joinWords([...names])}`;
}

/** A Complete setlist note for a song that is on a release (item 213): "Released on X", "Released on X and Y". */
export function releasedNote(titles: readonly string[]): string {
  return `Released on ${joinWords([...titles])}`;
}

/** The one note of a show whose every song is on a release, in place of a note on each song: "All songs released on X". */
export function allReleasedNote(titles: readonly string[]): string {
  return `All songs released on ${joinWords([...titles])}`;
}

/** The label of a release in the Recordings card, where a recording has its type. */
export const RELEASE_LABEL = "Release";

/** The name of a release's link to a listening service: "Live '85 on Spotify". */
export function releaseLinkName(title: string, service: string): string {
  return `${releaseLinkLead(title)}${service}`;
}

/** The words before the service in that name, for a link that shows only the service: "Live '85 on ". */
export function releaseLinkLead(title: string): string {
  return `${title} on `;
}

/** The note of a fragment in a set with no other piece, where it keeps its place: "A fragment", "A tease". */
export function loneFragmentNote(delivery: string | null): string {
  const noun = fragmentNoun(delivery, false);
  return noun.charAt(0).toUpperCase() + noun.slice(1);
}

/** A portion note as the tail of a note: ": first verse", with no closing full stop. Empty with none. */
function portionTail(portion: string | null): string {
  const note = portion?.trim().replace(/\.$/, "") ?? "";
  return note ? `: ${note}` : "";
}

/** The mark after the title of a song only part of which was performed (HSA-638). The Verbose view says which part. */
export const PARTIAL_MARK = "†";

/** What a screen reader hears after a title with `PARTIAL_MARK`. */
export const PARTIAL_WORDS = "partial";

/** What a screen reader hears after a title in italics (item 202). */
export const FROM_MEMORY_WORDS = "reported from someone's memory";

/** What each style of a setlist means, in its key (HSA-638, items 203 and 204). */
export const SETLIST_KEY_WORDS = {
  otherSinger: "sung by someone else",
  fromMemory: FROM_MEMORY_WORDS,
  tapeCut: "tape cut, songs may be missing",
  partial: PARTIAL_WORDS,
} as const;

/** The note of an aborted song, which keeps its place in the line: "Stopped before the end: a fire". */
export function stoppedNote(portion: string | null): string {
  return `Stopped before the end${portionTail(portion)}`;
}

/** The mark on a Complete setlist line where the recording is cut at a song's start or end (HSA-569; "//", user, 2026-12-17). */
export const TAPE_CUT_MARK = "//";

/** The heading of the Complete view's numbered song notes, under the sets (direction C, HSA-570). */
export const SONG_NOTES_TITLE = "Notes";

/** What the tape cut mark means: its hover text, and what a screen reader hears. */
export const TAPE_CUT_MEANING = "The recording is cut here: songs may be missing.";

/** What a screen reader hears for a note mark in the Complete setlist: "note 2". */
export function noteMarkLabel(number: number): string {
  return `note ${number}`;
}
