/** How a work was heard at a show where it was not played (item 146). */
export type HeardWord = "fragment" | "aborted" | "soundcheck" | "quote";

/** What a segment read must select to find its heard word. */
export const HEARD_SELECT = {
  id: true,
  extent: true,
  playedCertainty: true,
  set: { select: { showId: true, setType: { select: { includeInStats: true } } } },
} as const;

/**
 * The word for a segment that `heardWhere` passed: a segment of a set that does not count is a
 * soundcheck; otherwise its extent says fragment or aborted.
 */
export function heardWord(row: { extent: string; set: { setType: { includeInStats: boolean } } }): Exclude<HeardWord, "quote"> {
  if (!row.set.setType.includeInStats) return "soundcheck";
  return row.extent === "ABORTED" ? "aborted" : "fragment";
}
