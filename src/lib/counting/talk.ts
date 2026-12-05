/**
 * Talk (item 37): a spoken segment with no work. It has no extent or portion to state, so it is
 * stored complete, with no portion note. The show editor's form hides the two fields
 * (`segmentValues`), and the shared save clears them on every path (`clearTalkParts`), so an MCP
 * write and the editor store the same row (HSA-344). A spoken segment with a work is a recitation
 * of it, and keeps its extent. Pure: no database.
 */

/** The stored fields that make a segment talk. */
export interface TalkFacts {
  delivery: string | null | undefined;
  workId: unknown;
}

/** True for a spoken segment with no work. */
export function isTalkSegment(segment: TalkFacts): boolean {
  return segment.delivery === "SPOKEN" && segment.workId === null;
}

/** What a talk segment stores in place of an extent and a portion note. */
export const TALK_VALUES: Readonly<Record<"extent" | "portionNote", string | null>> = { extent: "COMPLETE", portionNote: null };
