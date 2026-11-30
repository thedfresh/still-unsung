import type { StageTalkFix, StageTalkPiece } from "./name-fixes.ts";

// Review list 03 (data-model items 64, 111, 128): what an old stage-talk row's text is, and the
// segments it becomes. Errors name the row's ID only, never its text (the repository is public).

/** At most this many characters fit in a segment's summary (item 106). */
export const SUMMARY_LIMIT = 300;

/** One segment a stage-talk row becomes. */
export interface StageTalkSegment {
  /** "show_banter:<id>", with ":<n>" added when the row becomes several segments. */
  legacyId: string;
  /** Its place among the row's segments, from 0. */
  index: number;
  summary: string | null;
  words: string | null;
  piece: StageTalkPiece | null;
}

/** The segments for one row. Throws when a passage is not in the old text, in order, or a summary is too long. */
export function stageTalkSegments(id: number, text: string, fix: StageTalkFix | undefined): StageTalkSegment[] {
  const legacyId = `show_banter:${id}`;
  if (!fix?.pieces) {
    if (!fix?.summary) return [{ legacyId, index: 0, summary: null, words: text, piece: null }];
    if (text.length > SUMMARY_LIMIT) throw new Error(`STAGE_TALK ${id}: the summary is over ${SUMMARY_LIMIT} characters`);
    return [{ legacyId, index: 0, summary: text, words: null, piece: null }];
  }
  let from = 0;
  return fix.pieces.map((piece, index) => {
    const passage = piece.summary ?? (piece.given ? undefined : piece.words);
    if (passage !== undefined) {
      const at = text.indexOf(passage, from);
      if (at < 0) throw new Error(`STAGE_TALK ${id} piece ${index + 1}: its passage is not in the old text after the piece before`);
      from = at + passage.length;
    }
    if ((piece.summary?.length ?? 0) > SUMMARY_LIMIT) throw new Error(`STAGE_TALK ${id} piece ${index + 1}: the summary is over ${SUMMARY_LIMIT} characters`);
    const pieceId = fix.pieces!.length === 1 ? legacyId : `${legacyId}:${index + 1}`;
    return { legacyId: pieceId, index, summary: piece.summary ?? null, words: piece.words ?? null, piece };
  });
}
