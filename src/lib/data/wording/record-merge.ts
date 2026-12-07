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

/**
 * The refusal of a merge whose record that goes is the evidence of saved changes: the change
 * history is never edited. The other way round may work: keep this record and merge the other one into it.
 */
export function mergeEvidenceWords(name: string, count: number): string {
  const changes = count === 1 ? "1 saved change names it" : `${count} saved changes name it`;
  return `The ${name} cannot be merged away: ${changes} as evidence, and the change history is never edited. Keep it instead: open the other record and merge that one into it.`;
}
