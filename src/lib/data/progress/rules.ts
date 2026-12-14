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

/** One place of the words version on a segment, for the words-sung switch: the portion entry that covers it, and its state. */
export interface PlaceMark {
  /** The index of the covering entry in the portion; null when the place is not sung. */
  entry: number | null;
  state: PassageState;
}

/**
 * The portion laid on the places of the words version, in order, for the words-sung switch (one
 * switch per place). Each entry takes the next place of its passage, so the portion follows the
 * version's order when every entry finds one. Null when it does not: a passage repeated more often
 * than the version has it, a different order, or a passage the version does not have (`passageId`
 * null: a new passage). The stored portion keeps only the order, so a portion that skips one of two
 * places of a passage reads as the earlier place, unless the entry names its `place` (the editor's
 * draft does, once the switch set it) and that place fits.
 */
export function placeMarks(places: ReadonlyArray<{ passageId: number }>, portion: ReadonlyArray<{ passageId: number | null; notHeard: boolean; place?: number }>): PlaceMark[] | null {
  const marks: PlaceMark[] = places.map(() => ({ entry: null, state: "notSung" }));
  let next = 0;
  for (const [index, entry] of portion.entries()) {
    const fits = entry.place !== undefined && entry.place >= next && places[entry.place]?.passageId === entry.passageId;
    let at = fits ? entry.place! : next;
    while (at < places.length && places[at].passageId !== entry.passageId) at++;
    if (entry.passageId === null || at >= places.length) return null;
    marks[at] = { entry: index, state: entry.notHeard ? "notHeard" : "sung" };
    next = at + 1;
  }
  return marks;
}

/**
 * The state of each place of the words version on one segment, in order (HSA-535): the squares of
 * a song's performance list and the switches of its segment panel both read `placeMarks`. Null
 * when the portion does not follow the version's order (a repeated chorus): the panel shows the
 * ordered list there, and the list's row says "order" in place of squares that may be wrong.
 */
export function placeStates(places: ReadonlyArray<{ passageId: number }>, portion: ReadonlyArray<{ passageId: number | null; notHeard: boolean; place?: number }>): PassageState[] | null {
  return placeMarks(places, portion)?.map((mark) => mark.state) ?? null;
}

/**
 * The squares of one row of a song's performance list (HSA-535): a state per place of the words
 * version; "order" when the portion leaves the version's order (`placeStates` is null); null when
 * the row names no words version.
 */
export type PerformanceSquares = PassageState[] | "order" | null;

/** The state after this one, as the switch cycles: sung, not heard, not sung, and sung again. */
export const nextPassageState = (state: PassageState): PassageState => PASSAGE_STATES[(PASSAGE_STATES.indexOf(state) + 1) % PASSAGE_STATES.length];

/** The progress of a list of segments, by the rules above. */
export function wordsProgress(segments: readonly ProgressSegment[]): WordsProgress {
  const documentable = segments.filter(wordsDocumentable);
  return { done: documentable.filter(wordsDocumented).length, of: documentable.length };
}
