/**
 * The setlist of the Show view, derived from the public segments. Pure functions: no database,
 * no React. The rules (the view-level grid, column "Show"):
 *
 * - Each set reads as one running line of songs: ">" for a segue, a comma otherwise.
 * - Every song is there, fragments included. A footnote marker carries what the title cannot:
 *   partial, fragment, cut, gap on the recording, who sang when not Hunter, a guest, a public
 *   note. One text has one footnote, however many songs share it.
 * - Certainty other than "confirmed" shows in words after the title, never only in a footnote.
 * - "To the tune of" shows after the title.
 * - The Show view has no song numbers (HSA-325); the Details view keeps them (`details.ts`).
 * - Talk and interview segments are not songs: the line marks where each fell, and the Stage
 *   talk section names each by the songs beside it and shows the words as heard when they are
 *   public, else the summary.
 */
import type { PublicLineupLine, PublicNote, PublicSegment, PublicSet } from "@/lib/data/public/show-types";
import { publicHref } from "@/lib/record-links";
import { isTalk } from "@/lib/data/setlist/numbers";
import { certaintyNote, deliveryWords, incompleteNote, interviewNote, talkLead } from "@/lib/data/wording";

export interface SetlistItem {
  id: number;
  kind: "song" | "talk";
  title: string;
  /** The song page of the work, when the work is public and has a slug (HSA-252). */
  href: string | null;
  /** Short words after the title, such as "to the tune of …". */
  aside: string | null;
  footnotes: number[];
  /** The number of the Stage talk entry, for a talk item. */
  talkNumber: number | null;
  joinsNext: boolean;
}

export interface SetlistSet {
  id: number;
  label: string;
  band: string | null;
  notes: PublicNote[];
  lineup: PublicLineupLine[];
  /** Why the setlist of the set is incomplete, in words; null when nothing is claimed. */
  incomplete: string | null;
  items: SetlistItem[];
}

export interface Footnote {
  number: number;
  /** Plain text, or Markdown for a public note. */
  text: string;
  markdown: boolean;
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
  footnotes: Footnote[];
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

/** A lineup line in words: "Jane Doe (bass), guest" or "John Roe, absent (probable)". */
export function lineupText(line: PublicLineupLine): string {
  const instruments = line.instruments.length > 0 ? ` (${line.instruments.join(", ")})` : "";
  const role = line.role === "member" ? "" : `, ${line.role}`;
  return `${line.name}${instruments}${role}${certaintyNote(line.certainty)}`;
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

function peopleNotes(segment: PublicSegment): string[] {
  const out: string[] = [];
  for (const vocal of segment.vocals) {
    if (!vocal.songLead) continue;
    out.push(vocal.name ? `Sung by ${vocal.name}.` : "Sung by another singer, who is not named.");
  }
  // The work's default singer in the lineup: the vocal entries are silent, so the page names the singer.
  for (const singer of segment.derivedSingers) out.push(`Sung by ${singer.name}.`);
  if (segment.deliveredBy) {
    const verb = (deliveryWords(segment.delivery) ?? "performed") === "sung" ? "Sung" : "Performed";
    out.push(`${verb} by ${segment.deliveredBy}${certaintyNote(segment.deliveredByCertainty)}.`);
  }
  // A lead of one part sang beside the song's singer: "lead on the bridge: Dana Part". An unknown one adds nothing.
  for (const vocal of segment.vocals) {
    if (vocal.role === "LEAD" && vocal.partWords && vocal.name) out.push(`${vocal.partWords}: ${vocal.name}.`);
  }
  for (const line of segment.lineup) {
    out.push(line.role === "absent" ? `Without ${lineupText({ ...line, role: "member" })}.` : `With ${lineupText(line)}.`);
  }
  return out;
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

class FootnoteList {
  readonly list: Footnote[] = [];
  private readonly byText = new Map<string, number>();

  number(text: string, markdown: boolean): number {
    const key = `${markdown}:${text}`;
    const known = this.byText.get(key);
    if (known !== undefined) return known;
    const number = this.list.length + 1;
    this.list.push({ number, text, markdown });
    this.byText.set(key, number);
    return number;
  }
}

interface Builder {
  footnotes: FootnoteList;
  talk: StageTalkEntry[];
  talkWords: Map<number, string>;
  setLabel: string;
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
      return { id: segment.id, kind: "talk", title: `Talk ${number}`, href: null, aside: null, footnotes: [], talkNumber: number, joinsNext: segment.joinsNext };
    }
    const footnotes = [
      ...songNotes(segment).map((text) => b.footnotes.number(text, false)),
      ...segment.notes.map((note) => b.footnotes.number(note.body, true)),
    ];
    return {
      id: segment.id,
      kind: "song",
      title: titleOf(segment),
      href: publicHref("Work", segment.workSlug),
      aside: asideOf(segment),
      footnotes,
      talkNumber: null,
      joinsNext: segment.joinsNext,
    };
  });
}

/** The setlist of the Show view, its footnotes and its stage talk, in show order. */
export function buildShowSetlist(sets: PublicSet[], talkWords: Map<number, string> = new Map()): ShowSetlist {
  const footnotes = new FootnoteList();
  const talk: StageTalkEntry[] = [];
  const out = sets.map(
    (set): SetlistSet => ({
      id: set.id,
      label: set.label,
      band: set.band,
      notes: set.notes,
      lineup: set.lineup,
      incomplete: incompleteNote(set.incompleteReason),
      items: buildItems(set.segments, { footnotes, talk, talkWords, setLabel: set.label }),
    }),
  );
  return { sets: out, footnotes: footnotes.list, talk };
}
