import type { DraftDoc, DraftSegment } from "./draft";
import { liveSets } from "./draft-moves";
import type { PanelGroup } from "./setlist-row";

/**
 * The segment panel (HSA-503): one panel for one setlist row, opened from the show's setlist or
 * from a song's performances. Pure functions: no database, no React.
 */

/**
 * The ids of the headings a row's tag brings into view, by the tag's group (HSA-534): the cards
 * "How it was played", "Words sung" and "Notes", and who played and sang inside the first.
 */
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

/**
 * Where the open row is, for the panel's header (HSA-534): "Segment 8 of 16 · Set 1", or
 * "Performance 2 of 3 in this show · Set 1" when ‹ › step through a song's performances.
 */
export function panelWhereWords(steps: Pick<PanelSteps, "position" | "count">, setNumber: number, ofSong: boolean): string {
  const set = `Set ${setNumber}`;
  if (steps.position === 0) return set;
  return ofSong ? `Performance ${steps.position} of ${steps.count} in this show · ${set}` : `Segment ${steps.position} of ${steps.count} · ${set}`;
}

/** A performance open in its song's panel (HSA-535): the row, where it is in the list, and the performances before and after it. */
export interface OpenSongPerformance<P> {
  performance: P;
  /** From 1. */
  position: number;
  count: number;
  earlier: { href: string; label: string } | null;
  later: { href: string; label: string } | null;
}

/**
 * The performance `segmentId` of a song's list, with its place in the list and its neighbours'
 * addresses on the song's page (`hrefOf`); null when the list has no such performance.
 */
export function openSongPerformance<P extends { segmentId: number; date: string; place: string }>(list: readonly P[], segmentId: number | null, hrefOf: (segmentId: number) => string): OpenSongPerformance<P> | null {
  const at = segmentId === null ? -1 : list.findIndex((one) => one.segmentId === segmentId);
  if (at < 0) return null;
  const step = (one: P | undefined) => (one ? { href: hrefOf(one.segmentId), label: [one.date, one.place].filter(Boolean).join(" · ") } : null);
  return { performance: list[at], position: at + 1, count: list.length, earlier: step(list[at - 1]), later: step(list[at + 1]) };
}

/** The context line of a performance opened from its song's list (HSA-535): "Performance 6 of 9 · Comfort". */
export function songPerformanceWords(position: number, count: number, band: string | null): string {
  return [`Performance ${position} of ${count}`, band].filter(Boolean).join(" · ");
}

/** The row the open row runs into (its segue): the next live row of the show; null when it stops, or is the last. */
export function segueTarget(doc: DraftDoc, segment: DraftSegment): DraftSegment | null {
  if (!segment.values.joinsNext) return null;
  const next = panelSteps(doc, segment.key, null).next;
  return liveSets(doc).flatMap((set) => set.segments).find((row) => row.key === next) ?? null;
}

/** "A", "A and B", "A, B and C". */
const listWords = (names: readonly string[]): string => (names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/**
 * The words of the "Sung by" chip of the "How it was played" card (HSA-534): the row's lead
 * singers; else the speaker of spoken words (`hunter`, the default, when none is named); else the
 * show's lineup, whose singers a row with none of its own takes.
 */
export function sungByWords(segment: DraftSegment, hunter: string): string {
  const leads = (segment.vocals ?? []).filter((vocal) => !vocal.removed && vocal.role === "LEAD").map((vocal) => vocal.personLabel ?? "someone not known");
  if (leads.length > 0) return `Sung by ${listWords(leads)}`;
  if (segment.values.delivery === "SPOKEN") return `Spoken by ${segment.values.deliveredBy?.label ?? hunter}`;
  return "Sung by the lineup";
}
