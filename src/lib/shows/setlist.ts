/**
 * The setlist of the Show view, derived from the public segments. Pure functions: no database,
 * no React. The rules (the view-level grid, column "Show"):
 *
 * - Each set reads as one running line of songs: ">" for a segue, a comma otherwise.
 * - Every song is there, fragments included: a fragment reads "fragment of X" in its place, an
 *   aborted song "X, stopped".
 * - No footnote numbers (HSA-382). Short words after the title say "to the tune of …", "partial"
 *   and a doubt that it was played ("probable", "possible"). Who sang shows by the title's colour
 *   (`singersOfItem`) and in the Performance notes (`performance-notes.ts`). Every other note of a
 *   song (`songNotes`) is in the Complete view, on its row.
 * - Certainty of the work other than "confirmed" shows in words in the title.
 * - The Show view has no song numbers (HSA-325); the Details view keeps them (`details.ts`).
 * - Talk and interview segments are not songs: the line marks where each fell, and the Stage
 *   talk section names each by the songs beside it and shows the words as heard when they are
 *   public, else the summary.
 * - A song Hunter sat out (item 153) keeps its place, in grey. Its footnote, "Hunter did not
 *   perform on this song.", is in the Complete view; the Performance notes list it. A set he sat
 *   out greys all its rows, with no footnote per row: the set's lineup line says so.
 */
import type { PublicLineupLine, PublicNote, PublicSegment, PublicSet } from "@/lib/data/public/show-types";
import { publicHref } from "@/lib/record-links";
import { isTalk } from "@/lib/data/setlist/numbers";
import { HUNTER_SAT_OUT_NOTE, PARTIAL_WORD, certaintyNote, certaintyWords, deliveryWords, guestLine, incompleteNote, interviewNote, performerRole, talkLead } from "@/lib/data/wording";
import { NO_SINGERS, singersOfItem, type ItemSingers } from "@/lib/shows/singers";

export interface SetlistItem {
  id: number;
  kind: "song" | "talk";
  title: string;
  /** The song page of the work, when the work is public and has a slug (HSA-252). */
  href: string | null;
  /** Short words after the title: "to the tune of …", "partial", "probable". Null with none. */
  aside: string | null;
  /** A fragment or tease (the counting module's mark): it reads "fragment of X" and is not a song. */
  fragment: boolean;
  /** An aborted song (the counting module's mark): it reads "X, stopped" and is not a song. */
  aborted: boolean;
  /** Who sang the song (`singersOfItem`). No one for a talk item. */
  singers: ItemSingers;
  /** The number of the Stage talk entry, for a talk item. */
  talkNumber: number | null;
  joinsNext: boolean;
  /** Hunter sat out this row, or its whole set (the counting module's `hunterSatOutIds`): the row is grey (item 153). */
  satOut: boolean;
}

export interface SetlistSet {
  id: number;
  label: string;
  band: string | null;
  notes: PublicNote[];
  lineup: PublicLineupLine[];
  /** Why the setlist of the set is incomplete, in words; null when nothing is claimed. */
  incomplete: string | null;
  /** Hunter sat out the whole set: every row is grey. */
  satOut: boolean;
  /** The set's own lineup line says it (`setAbsenceSaid`): then no row repeats the footnote. */
  absenceSaid: boolean;
  items: SetlistItem[];
}

export interface StageTalkEntry {
  number: number;
  id: number;
  /** Where the talk fell, named by the songs beside it: "Before A:", "After A:", "Between A and B:". */
  lead: string;
  /** The interview's title, for an interview segment, in words. */
  interview: string | null;
  /** The words as heard when they are public, else the summary; null with neither. */
  text: string | null;
  /** The text is the words as heard (shown as a quotation), not the summary. */
  isWords: boolean;
}

export interface ShowSetlist {
  sets: SetlistSet[];
  talk: StageTalkEntry[];
}

/** The title of a song item. A work that is not public never shows its title. */
export function titleOf(segment: PublicSegment): string {
  if (segment.workIsHidden) return "Title not public";
  if (segment.workTitle !== null) return `${segment.workTitle}${certaintyNote(segment.workCertainty)}`;
  if (segment.delivery === "RECORDING_PLAYED") return "Recording played";
  return "Unknown song";
}

/** "to the tune of …" after a title, when the song is sung to another song's tune. */
export function asideOf(segment: PublicSegment): string | null {
  if (!segment.tuneFrom) return null;
  return `to the tune of ${segment.tuneFrom.title ?? "a song whose title is not public"}${certaintyNote(segment.tuneFrom.certainty)}`;
}

/** A lineup line in words: "with Jane Doe on bass" (a guest, `guestLine`), "John Roe (bass), absent, probable" or "Ann Poe, possible" (a member). */
export function lineupText(line: PublicLineupLine): string {
  if (line.role === "guest") return guestLine(line.name, line.instruments, line.certainty, line.where);
  const instruments = line.instruments.length > 0 ? ` (${line.instruments.join(", ")})` : "";
  const words = certaintyWords(line.certainty);
  const part = line.role === "member" ? (words ? `, ${words}` : "") : `, ${performerRole(line.role, line.certainty)}`;
  return `${line.name}${instruments}${part}`;
}

const PLAYED: Record<string, string> = {
  PROBABLE: "Probably played: reported, but not on the known recording.",
  POSSIBLE: "Possibly played: reported, but not on the known recording.",
  UNKNOWN: "Not known if it was played.",
};

function extentNotes(segment: PublicSegment): string[] {
  // The footnote adds its own full stop, so the portion note's closing one is dropped.
  const note = segment.portionNote?.replace(/\.$/, "") ?? "";
  const portion = note ? `: ${note}` : "";
  switch (segment.extent) {
    case "PARTIAL":
      return [`Partial${portion || ": only part of the song"}.`];
    case "FRAGMENT":
      return [`A fragment or tease${portion}. It is not counted as a song.`];
    case "ABORTED":
      return [`Aborted: started, then stopped${portion}. It is not counted as a song.`];
    default:
      return note ? [`Portion: ${note}.`] : [];
  }
}

function deliveryNotes(segment: PublicSegment): string[] {
  switch (segment.delivery) {
    case "SUNG_A_CAPPELLA":
      return ["Sung a cappella."];
    case "PLAYED":
      return ["Played with no words."];
    case "SPOKEN":
      return ["Spoken, not sung."];
    case "RECORDING_PLAYED":
      return ["A recording played on air, not a live performance. It is not counted as a song."];
    default:
      return [];
  }
}

const capitalFirst = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

function peopleNotes(segment: PublicSegment): string[] {
  const out: string[] = [];
  // Who sang is decided once (`singersOfItem`): the lead entries, else the work's default singers.
  for (const singer of singersOfItem(segment).people) out.push(singer.name ? `Sung by ${singer.name}.` : "Sung by another singer, who is not named.");
  if (segment.deliveredBy) {
    const verb = (deliveryWords(segment.delivery) ?? "performed") === "sung" ? "Sung" : "Performed";
    out.push(`${verb} by ${segment.deliveredBy}${certaintyNote(segment.deliveredByCertainty)}.`);
  }
  // A lead of one part sang beside the song's singer: "lead on the bridge: Dana Part". An unknown one adds nothing.
  for (const vocal of segment.vocals) {
    if (vocal.role === "LEAD" && vocal.partWords && vocal.name) out.push(`${vocal.partWords}: ${vocal.name}.`);
  }
  // Whether Hunter sat out is the counting module's call (`PublicSegment.hunterSatOut`): one footnote, whatever the lines say.
  if (segment.hunterSatOut) out.push(HUNTER_SAT_OUT_NOTE);
  for (const line of segment.lineup) {
    if (line.isHunter && line.role === "absent") continue;
    if (line.role === "absent") out.push(`Without ${lineupText({ ...line, role: "member" })}.`);
    else out.push(line.role === "guest" ? `${capitalFirst(lineupText(line))}.` : `With ${lineupText(line)}.`);
  }
  return out;
}

/**
 * Whether the set's own lineup line says Hunter was absent. The counting module decides that he
 * sat out (`PublicSet.hunterSatOut`), private entries too; only a public line says it on the page.
 * With no such line, each row of the set keeps its own footnote.
 */
export function setAbsenceSaid(set: PublicSet): boolean {
  return set.lineup.some((line) => line.isHunter && line.role === "absent");
}

/** The plain-text footnotes of one song, in a fixed order. */
export function songNotes(segment: PublicSegment): string[] {
  const out = [...extentNotes(segment), ...deliveryNotes(segment)];
  const played = segment.playedCertainty === "CONFIRMED" ? null : PLAYED[segment.playedCertainty];
  if (played) out.push(played);
  if (segment.cutAtStart) out.push("The recording starts after the song began.");
  if (segment.cutAtEnd) out.push("The recording stops before the song ended.");
  if (segment.hasGaps) out.push("The recording has a gap in this song.");
  return [...out, ...peopleNotes(segment)];
}

/** The short words after a Compact title: the tune, "partial", and a doubt that it was played. Null with none. */
export function compactAside(segment: PublicSegment): string | null {
  // "Not known if it was played" needs a sentence: it stays in the Complete view.
  const played = segment.playedCertainty === "UNKNOWN" ? null : certaintyWords(segment.playedCertainty);
  const words = [asideOf(segment), segment.extent === "PARTIAL" ? PARTIAL_WORD : null, played];
  const present = words.filter((word): word is string => word !== null);
  return present.length > 0 ? present.join(", ") : null;
}

interface Builder {
  talk: StageTalkEntry[];
  talkWords: Map<number, string>;
  setLabel: string;
  setSatOut: boolean;
  /** The set's lineup line says Hunter was absent: its rows need no footnote. */
  setSaid: boolean;
}

/** The title of the nearest song before or after a talk in its set, or null at the edge. */
function neighbourTitle(segments: PublicSegment[], from: number, step: 1 | -1): string | null {
  for (let at = from + step; at >= 0 && at < segments.length; at += step) if (!isTalk(segments[at])) return titleOf(segments[at]);
  return null;
}

function buildItems(segments: PublicSegment[], b: Builder): SetlistItem[] {
  return segments.map((segment, at): SetlistItem => {
    if (isTalk(segment)) {
      const number = b.talk.length + 1;
      const words = b.talkWords.get(segment.id) ?? null;
      b.talk.push({
        number,
        id: segment.id,
        lead: talkLead(neighbourTitle(segments, at, -1), neighbourTitle(segments, at, 1), b.setLabel),
        interview: segment.workTitle === null ? null : interviewNote(segment.workTitle),
        text: words ?? segment.summary,
        isWords: words !== null,
      });
      return { id: segment.id, kind: "talk", title: `Talk ${number}`, href: null, aside: null, fragment: false, aborted: false, singers: NO_SINGERS, talkNumber: number, joinsNext: segment.joinsNext, satOut: b.setSatOut || segment.hunterSatOut };
    }
    return {
      id: segment.id,
      kind: "song",
      title: titleOf(segment),
      href: publicHref("Work", segment.workSlug),
      aside: compactAside(segment),
      fragment: segment.counting === "fragment",
      aborted: segment.counting === "aborted",
      singers: singersOfItem(segment),
      talkNumber: null,
      joinsNext: segment.joinsNext,
      satOut: b.setSatOut || segment.hunterSatOut,
    };
  });
}

/** The setlist of the Compact view and its stage talk, in show order. */
export function buildShowSetlist(sets: PublicSet[], talkWords: Map<number, string> = new Map()): ShowSetlist {
  const talk: StageTalkEntry[] = [];
  const out = sets.map(
    (set): SetlistSet => ({
      id: set.id,
      label: set.label,
      band: set.band,
      notes: set.notes,
      lineup: set.lineup,
      incomplete: incompleteNote(set.incompleteReason),
      satOut: set.hunterSatOut,
      absenceSaid: setAbsenceSaid(set),
      items: buildItems(set.segments, { talk, talkWords, setLabel: set.label, setSatOut: set.hunterSatOut, setSaid: setAbsenceSaid(set) }),
    }),
  );
  return { sets: out, talk };
}
