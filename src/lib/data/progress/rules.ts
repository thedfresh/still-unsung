/**
 * The words-sung rules (data-model items 190 and 191), written once. Pure: no database, no React.
 * The list forms in `where.ts` and `lists.ts` give the same answers in a fixed number of queries.
 *
 * - A passage of the words version is sung (in the segment's portion), not heard (in the portion,
 *   marked: the recording does not let you hear it), or not sung (not in the portion). Item 190.
 * - A segment's words are documentable when its words version has passages and the segment is a
 *   play by the counting rule. Talk, instrumentals, fragments and works without passages are not.
 * - A documentable segment is documented once it has at least one passage covered, sung or not
 *   heard. "Not sung" is the absence of a mark, so a segment with no marks is not done. Item 191.
 */

/** The three states of a passage of the words version on one segment: the words-sung switch. */
export type PassageState = "sung" | "notHeard" | "notSung";

/** The states in the order the switch cycles them. */
export const PASSAGE_STATES: readonly PassageState[] = ["sung", "notHeard", "notSung"];

/** A passage covered, as the rule reads it. */
export interface ProgressEntry {
  passageId: number;
  notHeard: boolean;
}

/** A segment, as the words-documented rule reads it. */
export interface ProgressSegment {
  /** True when the segment is a play by the counting rule (`playWhere`). */
  plays: boolean;
  /** The passages of its words version: its own, else its work's display version. */
  versionPassages: number;
  /** Its passages covered (`PortionEntry`), sung or not heard. */
  portion: readonly ProgressEntry[];
}

/**
 * The state of one passage of the version on a segment. A passage covered more than once is sung
 * when any of its entries is heard, and not heard only when every entry is marked.
 */
export function passageState(segment: Pick<ProgressSegment, "portion">, versionPassage: { passageId: number }): PassageState {
  const entries = segment.portion.filter((entry) => entry.passageId === versionPassage.passageId);
  if (entries.length === 0) return "notSung";
  return entries.some((entry) => !entry.notHeard) ? "sung" : "notHeard";
}

/** True when the segment's words count toward "words documented" (item 191). */
export function wordsDocumentable(segment: Pick<ProgressSegment, "plays" | "versionPassages">): boolean {
  return segment.plays && segment.versionPassages > 0;
}

/** True when the segment is documentable and someone marked at least one passage, sung or not heard (item 191). */
export function wordsDocumented(segment: ProgressSegment): boolean {
  return wordsDocumentable(segment) && segment.portion.length > 0;
}

/** "N of M": the documented segments of the documentable ones. */
export interface WordsProgress {
  done: number;
  of: number;
}

/** The progress of a list of segments, by the rules above. */
export function wordsProgress(segments: readonly ProgressSegment[]): WordsProgress {
  const documentable = segments.filter(wordsDocumentable);
  return { done: documentable.filter(wordsDocumented).length, of: documentable.length };
}
