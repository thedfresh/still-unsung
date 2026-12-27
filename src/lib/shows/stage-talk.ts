/**
 * Which stage talk the Complete view shows (plan log, 2026-12-27; data-model item 216). Pure: no
 * database, no React.
 *
 * - The Complete view shows only flagged talk ("show on the show page"); the Verbose view shows
 *   all of it.
 * - An exchange stays whole: if one of its talk segments is flagged, the whole entry shows, with
 *   the fragments inside it.
 * - The flag does not apply on a show of the type Interview: there all talk shows. The show's type
 *   tells it, because talk on an interview has no work (item 138).
 */
import { showTypeKind } from "@/lib/data/wording/shows";

/** The flag in words, for the show editor's check box, its change lines and the change readout. */
export const SHOW_ON_PAGE_LABEL = "Show in Stage talk on the show page";

/** Whether the flag decides the Complete view's talk on a show of this type: not on an interview. */
export function talkFlagApplies(showType: string): boolean {
  return showTypeKind(showType) !== "interview";
}

/** One speaker's turn in a talk. */
export interface TalkLine {
  id: number;
  /** Who speaks, only in a talk where someone other than Hunter speaks. */
  speaker: { name: string; doubt: string | null } | null;
  /** The words as heard when they are public, else the summary; null with neither. */
  text: string | null;
  /** The text is the words as heard (shown as a quotation), not the summary. */
  isWords: boolean;
  /** Set for a fragment of a song inside the exchange, not a turn of talk: its text is the words sung, when they are public. */
  fragment?: { lead: string; title: string; doubt?: string; href: string | null };
}

/** Talk with no song on the line between its lines: one conversation under one lead. A fragment inside it is a line of its own. */
export interface StageTalkEntry {
  number: number;
  id: number;
  /** Where the talk fell, named by a song beside it (`talkLead`): "Before A", else "After A". */
  lead: string;
  /** The interview's title, for an interview segment, in words. */
  interview: string | null;
  lines: TalkLine[];
  /** One of its talk segments is flagged for the Complete view: the whole entry shows (`shownTalk`). */
  flagged: boolean;
}

/**
 * The entries the Complete view shows, numbered again from 1, and whether it leaves any out. With
 * the flag off (an interview), every entry shows.
 */
export function shownTalk(entries: readonly StageTalkEntry[], flagApplies: boolean): { entries: StageTalkEntry[]; leftOut: boolean } {
  if (!flagApplies) return { entries: [...entries], leftOut: false };
  const kept = entries.filter((entry) => entry.flagged).map((entry, at) => ({ ...entry, number: at + 1 }));
  return { entries: kept, leftOut: kept.length < entries.length };
}
