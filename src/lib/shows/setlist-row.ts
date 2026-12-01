import type { DraftSegment } from "./draft";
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
 * The chips of a row: only what differs from the default. A delivery other than the work's
 * default (a work with none is sung), an extent other than complete, a cut at the start or end,
 * gaps, a guest and a lead singer. The rest of the facts are in the opened row.
 */
export function chipsOf(segment: DraftSegment): string[] {
  const state = rowState(segment);
  if (state === "blank" || state === "unresolved") return [];
  const { values, facts } = segment;
  const spoken = values.delivery === "SPOKEN";
  const hasWork = state === "work" || state === "newWork";
  const fallback = hasWork ? (segment.workDefaultDelivery ?? "SUNG") : null;
  const chips: string[] = [];
  if (hasWork && values.delivery !== "" && values.delivery !== fallback) chips.push(DELIVERY_WORDS[values.delivery] ?? values.delivery.toLowerCase());
  if (!spoken && values.extent !== "COMPLETE") chips.push(values.extent.toLowerCase());
  if (facts?.cutAtStart) chips.push("cut at start");
  if (facts?.cutAtEnd) chips.push("cut at end");
  if (facts?.hasGaps) chips.push("gaps");
  if (facts && facts.guests.length > 0) chips.push(`guest: ${facts.guests.join(", ")}`);
  if (facts?.leadSinger) chips.push(`lead: ${facts.leadSinger}`);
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
