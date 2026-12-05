import { entryRole } from "@/lib/membership/members";
import type { DraftSegment } from "./draft";
import { isWholeRow, scopeWords } from "./draft-vocals";
import { certaintyNote } from "@/lib/data/wording/dates";
import type { SegmentDraft } from "./edit-edits";
import type { SegmentLyrics } from "./edit-types";

/**
 * What one setlist row shows, worked out from its draft segment. Pure functions: no database,
 * no React. A row is in one of six states:
 * - `blank`: a new row with nothing typed yet. It saves nothing.
 * - `unresolved`: a title is typed, or was cleared, and no work, talk or unknown song is chosen.
 * - `work`: a work of the catalogue is picked.
 * - `newWork`: a work to make in the same save, named by the title.
 * - `talk`: a spoken segment with no work.
 * - `unknown`: a song with no work (the unknown-song choice, never a fake work).
 */
export type RowState = "blank" | "unresolved" | "work" | "newWork" | "talk" | "unknown";

export const DELIVERY_WORDS: Record<string, string> = {
  SUNG: "sung",
  SUNG_A_CAPPELLA: "sung a cappella",
  PLAYED: "played, no words",
  SPOKEN: "spoken",
  RECORDING_PLAYED: "a recording played",
};

export function rowState(segment: DraftSegment): RowState {
  if (segment.typed !== undefined) return segment.id === null && segment.typed.trim() === "" ? "blank" : "unresolved";
  if (segment.newWork) return "newWork";
  if (segment.values.workId !== null) return "work";
  return segment.values.delivery === "SPOKEN" ? "talk" : "unknown";
}

/** The text of the title field. */
export function titleText(segment: DraftSegment): string {
  switch (rowState(segment)) {
    case "blank":
    case "unresolved":
      return segment.typed ?? "";
    case "talk":
      return "Talk";
    case "unknown":
      return "Unknown song";
    default:
      return segment.workLabel ?? "";
  }
}

/** A title that no work, talk or unknown song takes yet. */
export const isUnresolved = (segment: DraftSegment) => rowState(segment) === "unresolved";
export const isBlankRow = (segment: DraftSegment) => rowState(segment) === "blank";

/**
 * The exceptions of who played and sang, from the draft: "+ name" for a guest, "name sings" for a
 * guest who sings, "− name" for a person not on this song, "lead: name" for a lead vocal, with its
 * passage or description when it leads only part of the song ("lead: name (passage: bridge)"). A guest
 * or a member comes from `entryRole` of the membership module. The plain lineup gives no chip.
 */
export function whoChips(segment: DraftSegment, memberIds: ReadonlySet<number>): string[] {
  const entries = (segment.lineup ?? []).filter((entry) => !entry.removed);
  const guests = entries.filter((entry) => entryRole({ personId: entry.personId, absent: entry.absent, memberOverride: entry.memberOverride ?? null }, memberIds) === "guest");
  const lead = (segment.vocals ?? []).filter((vocal) => !vocal.removed && vocal.role === "LEAD");
  return [
    ...guests.map((entry) => `+ ${entry.personLabel}`),
    ...guests.filter((entry) => entry.sings).map((entry) => `${entry.personLabel} sings`),
    ...entries.filter((entry) => entry.absent).map((entry) => `− ${entry.personLabel}`),
    ...lead.map((vocal) => `lead: ${vocal.personLabel ?? "unknown"}${isWholeRow(vocal) ? "" : ` (${scopeWords(vocal)})`}`),
  ];
}

/**
 * The chips of how sure, where the words and tune come from, and who spoke it (HSA-229). The row
 * names the speaker only when it is not Robert Hunter, the default: no person, or Hunter named.
 */
function detailChips(values: SegmentDraft, hasWork: boolean, hunterId: number | null): string[] {
  const chips: string[] = [];
  if (values.playedCertainty !== "CONFIRMED") chips.push(`played${certaintyNote(values.playedCertainty)}`);
  if (hasWork && values.workCertainty !== "CONFIRMED") chips.push(`work${certaintyNote(values.workCertainty)}`);
  if (values.wordsFrom) chips.push(`words from ${values.wordsFrom.label}${certaintyNote(values.wordsFromCertainty)}`);
  if (values.tuneFrom) chips.push(`tune from ${values.tuneFrom.label}${certaintyNote(values.tuneFromCertainty)}`);
  const by = values.delivery === "SPOKEN" ? "spoken by" : "by";
  const speaker = values.deliveredBy && values.deliveredBy.id !== hunterId ? values.deliveredBy : null;
  if (speaker) chips.push(`${by} ${speaker.label}${certaintyNote(values.deliveredByCertainty)}`);
  else if (values.deliveredByCertainty !== "CONFIRMED") chips.push(`speaker${certaintyNote(values.deliveredByCertainty)}`);
  return chips;
}

/**
 * The chips of a row: only what differs from the default. A delivery other than the work's
 * default (a work with none is sung), an extent other than complete (talk has none), a cut at the
 * start or end, gaps, how sure when not confirmed, where the words and tune come from, a speaker
 * other than Hunter, and who played and sang when it differs (`whoChips`). The rest of the facts
 * are in the opened row.
 */
export function chipsOf(segment: DraftSegment, memberIds: ReadonlySet<number> = new Set(), hunterId: number | null = null): string[] {
  const state = rowState(segment);
  if (state === "blank" || state === "unresolved") return [];
  const { values } = segment;
  const hasWork = state === "work" || state === "newWork";
  const fallback = hasWork ? (segment.workDefaultDelivery ?? "SUNG") : null;
  const chips: string[] = [];
  if (hasWork && values.delivery !== "" && values.delivery !== fallback) chips.push(DELIVERY_WORDS[values.delivery] ?? values.delivery.toLowerCase());
  if (state !== "talk" && values.extent !== "COMPLETE") chips.push(values.extent.toLowerCase());
  if (values.cutAtStart) chips.push("cut at start");
  if (values.cutAtEnd) chips.push("cut at end");
  if (values.hasGaps) chips.push("gaps");
  chips.push(...detailChips(values, hasWork, hunterId));
  chips.push(...whoChips(segment, memberIds));
  return chips;
}

/** The grey line under a row that has lyrics, or null when it has none. */
export function lyricsLine(lyrics: SegmentLyrics | undefined): string | null {
  if (!lyrics) return null;
  const parts = [
    lyrics.passages.length > 0 ? `Passages: ${lyrics.passages.join(", ")}` : null,
    lyrics.motifs.length > 0 ? `Motifs: ${lyrics.motifs.join(", ")}` : null,
    lyrics.newWords.length > 0 ? `New words: ${lyrics.newWords.join(", ")}` : null,
  ].filter((part): part is string => part !== null);
  return parts.length > 0 ? parts.join(" · ") : null;
}
