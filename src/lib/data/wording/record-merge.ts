import { ATTACHMENT_PHRASES, countsByKind, LINK_PHRASES, type KindPhrases } from "./record-delete";

/**
 * How the merge of two works, people, bands, places or sources reads (HSA-403): what moves to the
 * record that stays, what goes because the record that stays already has it, which names become
 * other names, and which addresses send readers on. The admin's review and the save's refusal read
 * these words, so they agree. Pure: no database.
 */

/** What moves to the record that stays, by the model that pointed at the record that goes. One phrase for each model. */
export const MOVE_PHRASES: KindPhrases = [
  [["Show"], "show", "shows"],
  [["Set"], "set", "sets"],
  [["Segment"], "row", "rows"],
  [["LineupEntry"], "lineup entry", "lineup entries"],
  [["VocalEntry"], "vocal entry", "vocal entries"],
  [["BillEntry"], "bill row", "bill rows"],
  [["Recording"], "recording", "recordings"],
  [["Period"], "period", "periods"],
  [["Place"], "place inside it", "places inside it"],
  [["PlaceName"], "name", "names"],
  [["Work"], "work", "works"],
  [["Passage"], "passage", "passages"],
  [["Version"], "version", "versions"],
  [["Variant"], "variant", "variants"],
  [["Rendition"], "rendition", "renditions"],
  ...LINK_PHRASES,
  [["PersonInstrument"], "instrument", "instruments"],
  ...ATTACHMENT_PHRASES,
];

/** True when a model has its own words in the review: a test fails on a model that can move and has none. */
export const hasMoveWords = (model: string): boolean => MOVE_PHRASES.some(([types]) => types.includes(model));

/** "3 rows", "1 citation": what moves, or what goes as a twin, by kind and count. */
export const moveCounts = (items: ReadonlyArray<{ type: string }>): string[] => countsByKind(MOVE_PHRASES, items);

/** The opener in the editor: "Merge into another work…". */
export const mergeThisWords = (noun: string): string => `Merge into another ${noun}…`;

/** The review's title. */
export const mergeTitleWords = (noun: string): string => `Merge this ${noun} into another`;

/** The picker's label in the review. */
export const keepPickWords = (noun: string): string => `The ${noun} to keep`;

/** The line before a record is picked. */
export const pickFirstWords = (noun: string): string => `Find the ${noun} to keep. This ${noun} goes, and everything on it moves there.`;

/** The status line while the review reads. */
export const readingMergeWords = "Reading what moves…";

/** The head of the review: `The work "A" goes. Everything on it moves to the work "B".` */
export const mergeHeadWords = (loser: string, survivor: string): string => `The ${loser} goes. Everything on it moves to the ${survivor}.`;

/** What moves, in the review. */
export const movesWords = (moves: readonly string[]): string => (moves.length > 0 ? `These move, in the same save: ${moves.join(", ")}.` : "Nothing is attached to it, so nothing moves.");

/** What goes because the record that stays already has the same. */
export const twinsWords = (survivor: string, twins: readonly string[]): string => `The ${survivor} already has these, so the copies go: ${twins.join(", ")}.`;

/** The names that become other names of the record that stays. */
export const namesWords = (survivor: string, names: readonly string[]): string => `These become other names of the ${survivor}, so search still finds it: ${names.map((n) => `"${n}"`).join(", ")}.`;

/** An address of the record that goes now sends readers to the record that stays: its path, or its name when it has no page yet. */
export const addressWords = (from: string, to: string): string => `${from} sends readers to ${to}.`;

/** The head of the address lines. */
export const ADDRESSES_HEAD = "Its old addresses send readers on, with one redirect:";

/** What does not move: the fields of the record that goes. */
export const ownFieldsWords = (loser: string, survivor: string): string => `The ${survivor} keeps its own facts, such as its dates and page text. Those of the ${loser} do not move; Undo brings them back.`;

/** The note under the review: one Undo brings both records back. */
export const mergeUndoWords = (noun: string): string => `Unsaved changes in this editor go too. One Undo in the changes brings this ${noun} back and moves everything back to it.`;

/** The merge button: `Merge into the work "B"`. */
export const mergeButtonWords = (survivor: string | null, noun: string): string => (survivor ? `Merge into the ${survivor}` : `Merge into another ${noun}`);

/** The merge button while the save runs. */
export const MERGING_WORDS = "Merging…";

/** The button that closes the review without merging. */
export const KEEP_BOTH_WORDS = "Keep both";

/** The message when the review changed while it was open. */
export const mergeChangedWords = (noun: string): string => `What moves with this ${noun} changed while the review was open. Read the new list, then merge again.`;

/** The line on the kept record after the merge: `Merged the work "A" into this work.` */
export const mergedLineWords = (loser: string, noun: string): string => `Merged the ${loser} into this ${noun}.`;

/** The line after an undo of the merge. */
export const mergeUndoneWords = (loser: string): string => `The ${loser} is back: the merge was undone.`;

/** The review's line for the evidence that moves: `2 saved changes now name the person "A" as their evidence.` */
export const evidenceCountWords = (survivor: string, count: number): string => `${count === 1 ? "1 saved change now names" : `${count} saved changes now name`} the ${survivor} as ${count === 1 ? "its" : "their"} evidence`;

/** The same line with its Undo note, in the review. */
export const evidenceWords = (survivor: string, count: number): string => `${evidenceCountWords(survivor, count)}. One Undo points ${count === 1 ? "it" : "them"} back.`;

/** A link that goes because it would join the record that stays to itself: `the link between "A" and its part "P" goes`. */
export function selfLinkWord(model: string, first: string, second: string): string {
  return model === "SuitePart" ? `the link between "${first}" and its part "${second}" goes` : `the mention between "${first}" and "${second}" goes`;
}

/**
 * Lineup entries of one context that are joined with the kept one: `1 lineup entry is joined with
 * the kept one, which now also has vocals`. `adds` is what the kept entry gains.
 */
export function joinWords(count: number, adds: readonly string[]): string {
  const list = adds.length < 2 ? adds.join("") : `${adds.slice(0, -1).join(", ")} and ${adds[adds.length - 1]}`;
  return count === 1 ? `1 lineup entry is joined with the kept one, which now also has ${list}` : `${count} lineup entries are joined with the kept ones, which now also have ${list}`;
}

/** The review's line for the joined lineup entries. */
export const joinsWords = (joins: readonly string[]): string => `${joins.join("; ")}.`;

/** The review's line for the links that go. */
export const linksWords = (links: readonly string[]): string => `A record cannot be linked to itself, so ${links.join("; ")}.`;

/** The refusal when a unique value is taken twice: the review found it in its trial, so nothing was saved. */
export const UNIQUE_CLASH_WORDS = "The merge cannot go ahead: two rows would end up with a value that must be unique, and the merge cannot tell which one to keep. Change one of them by hand first, then merge.";

/** The refusal when a record changed while the review read it. */
export const CHANGED_WHILE_READING_WORDS = "A record changed while the review was read. Pick the record again.";
