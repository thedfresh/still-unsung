import { citationCount } from "@/lib/citations/cite";
import { certaintyNote } from "@/lib/data/wording/dates";
import { countPart, summaryWords, wordCount } from "@/lib/data/wording/record-groups";
import type { DraftDoc, DraftSegment } from "./draft";
import { liveEntries, liveRenditions, liveTicks } from "./draft-lyrics";
import { liveSets } from "./draft-moves";
import { DELIVERY_WORDS, NOT_PUBLIC_TAG, whoChips, type PanelGroup } from "./setlist-row";

/**
 * The segment panel (HSA-503): one panel for one setlist row, opened from the show's setlist or
 * from a song's performances. Pure functions: no database, no React.
 */

/** The ids of the panel's groups, by the group a row's tag names: a click on a tag opens its group. */
export const PANEL_GROUP_IDS: Record<PanelGroup, string> = {
  words: "segment-words",
  how: "segment-how",
  who: "segment-who",
  notes: "segment-notes",
};

/**
 * The rows that the panel's ‹ › step through, in the setlist's order: every live row of the show,
 * or, opened from a song's performances, only the rows of that work.
 */
export function panelRowKeys(doc: DraftDoc, workId: number | null): string[] {
  return liveSets(doc).flatMap((set) => set.segments.filter((segment) => !segment.removed && (workId === null || (!segment.newWork && segment.values.workId === workId))).map((segment) => segment.key));
}

/** The row before and after the open row in the panel's list, and where the open row is in it; null at an end. */
export interface PanelSteps {
  previous: string | null;
  next: string | null;
  /** The open row's place in the list, from 1; 0 when the row is not in it. */
  position: number;
  count: number;
}

export function panelSteps(doc: DraftDoc, key: string, workId: number | null): PanelSteps {
  const keys = panelRowKeys(doc, workId);
  const at = keys.indexOf(key);
  if (at < 0) return { previous: null, next: null, position: 0, count: keys.length };
  return { previous: keys[at - 1] ?? null, next: keys[at + 1] ?? null, position: at + 1, count: keys.length };
}

/**
 * The work whose rows the panel's ‹ › step through for the open row: the song the show was opened
 * from, when the row is one of its rows; else null, and ‹ › step through the whole setlist. So a
 * row of another work, picked in the setlist, never steps to another show.
 */
export function stepWorkOf(doc: DraftDoc, key: string, fromWork: number | null): number | null {
  return fromWork !== null && panelRowKeys(doc, fromWork).includes(key) ? fromWork : null;
}

/** `?row=last`: the show was opened by "Previous performance", so it opens at its last row of the work. */
export const LAST_ROW = "last";

/** The address of a show opened by "Previous performance": the same, at the show's last row of the work. */
export function lastRowHref(href: string): string {
  const [path, query = ""] = href.split("?");
  const params = new URLSearchParams(query);
  params.set("row", LAST_ROW);
  return `${path}?${params.toString()}`;
}

/**
 * The row the panel opens with, when the address names no row of its own: from a song's
 * performances, the show's first row of the work, or its last when `row` is `last`; else none.
 */
export function openingPanelRow(doc: DraftDoc, workId: number | null, row: string | null = null): string | null {
  if (workId === null) return null;
  const keys = panelRowKeys(doc, workId);
  return (row === LAST_ROW ? keys.at(-1) : keys[0]) ?? null;
}

/** "Words sung": the words version, the passages covered, the variants ticked, the renditions and the words as heard. */
function wordsSummary(segment: DraftSegment): string {
  const { values } = segment;
  return summaryWords([
    values.wordsVersion ? `Words: ${values.wordsVersion.label}` : null,
    countPart("Passages", liveEntries(segment).length),
    countPart("Variants", liveTicks(segment).length),
    countPart("Renditions", liveRenditions(segment).length),
    values.wordsAsHeard.trim() !== "" ? "words as heard" : null,
  ]);
}

/** "How": the delivery, the extent, the segue, the cuts and gaps, and how sure it was played. */
function howSummary(segment: DraftSegment): string {
  const { values } = segment;
  return summaryWords([
    values.delivery === "" ? "Work default" : (DELIVERY_WORDS[values.delivery] ?? values.delivery.toLowerCase()),
    values.extent.toLowerCase(),
    values.joinsNext ? "segue" : null,
    values.cutAtStart ? "cut at start" : null,
    values.cutAtEnd ? "cut at end" : null,
    values.hasGaps ? "gaps" : null,
    values.playedCertainty === "CONFIRMED" ? null : `played${certaintyNote(values.playedCertainty)}`,
  ]);
}

/** "Who": the speaker when not the default, and who played and sang when it differs from the lineup. */
function whoSummary(segment: DraftSegment, memberIds: ReadonlySet<number>, hunterId: number | null): string {
  const { deliveredBy } = segment.values;
  const speaker = deliveredBy && deliveredBy.id !== hunterId ? `by ${deliveredBy.label}` : null;
  const parts = [speaker, ...whoChips(segment, memberIds)];
  return parts.some(Boolean) ? summaryWords(parts) : "The show's lineup";
}

/** "Notes and citations": notes, citations, the page text and who sees the row. */
function notesSummary(doc: DraftDoc, segment: DraftSegment): string {
  const panel = doc.panels[segment.key];
  const words = wordCount(segment.values.pageText);
  return summaryWords([
    countPart("Notes", panel?.notes.filter((note) => !note.removed).length ?? 0),
    countPart("Citations", citationCount(panel?.citations)),
    words > 0 ? `Page text: ${words} ${words === 1 ? "word" : "words"}` : null,
    segment.values.publicMark ? null : NOT_PUBLIC_TAG,
  ]);
}

/** The one-line summary of each closed group of the panel. */
export function panelSummaries(doc: DraftDoc, segment: DraftSegment, memberIds: ReadonlySet<number> = new Set(), hunterId: number | null = null): Record<PanelGroup, string> {
  return {
    words: wordsSummary(segment),
    how: howSummary(segment),
    who: whoSummary(segment, memberIds, hunterId),
    notes: notesSummary(doc, segment),
  };
}
