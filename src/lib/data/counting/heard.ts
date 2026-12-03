import { PLAYED_EXTENTS } from "./where";

/** How a work was heard at a show where it was not played (item 146). */
export type HeardWord = "fragment" | "aborted" | "soundcheck" | "quote";

/** What a segment read must select to find its heard word. */
export const HEARD_SELECT = {
  id: true,
  extent: true,
  playedCertainty: true,
  set: { select: { showId: true, setType: { select: { includeInStats: true } } } },
} as const;

interface MarkedRow {
  extent: string;
  set: { setType: { includeInStats: boolean } };
}

/**
 * The word for a segment that `heardWhere` passed: a segment of a set that does not count is a
 * soundcheck; otherwise its extent says fragment or aborted.
 */
export function heardWord(row: MarkedRow): Exclude<HeardWord, "quote"> {
  if (!row.set.setType.includeInStats) return "soundcheck";
  return row.extent === "ABORTED" ? "aborted" : "fragment";
}

/**
 * Which of the two rules a segment that `playedOrHeardWhere` passed is in: "played" when it is in a
 * set whose type counts and is complete or partial (`countedPlayWhere`), else its heard word. It
 * only tells the two rules apart on rows the database already passed; it decides nothing else.
 */
export function playedOrHeardMark(row: MarkedRow): "played" | Exclude<HeardWord, "quote"> {
  const playedExtent = (PLAYED_EXTENTS as readonly string[]).includes(row.extent);
  return row.set.setType.includeInStats && playedExtent ? "played" : heardWord(row);
}
