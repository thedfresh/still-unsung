/**
 * How the delete of a work, person, band, place or source reads (HSA-402): what goes with the
 * record, by kind and count, and what blocks it, by kind, count and where each one is. The admin's
 * review and the save's refusal (the admin and the MCP tools) read these words, so they agree.
 * Pure: no database.
 */

/** A record that goes, or blocks, by its type. */
interface Typed {
  type: string;
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** A table of phrases: the types each phrase counts, then its singular and plural. */
export type KindPhrases = ReadonlyArray<readonly [types: readonly string[], one: string, many: string]>;

/**
 * One count for each phrase of the table that has records, in the table's order: "2 rows",
 * "1 citation". A delete's review uses it for what goes: a show's (`describeAttached`) and a
 * record's (`recordGoesWords`).
 */
export function countsByKind(phrases: KindPhrases, items: readonly Typed[]): string[] {
  return phrases
    .map(([types, one, many]) => [items.filter((item) => types.includes(item.type)).length, one, many] as const)
    .filter(([n]) => n > 0)
    .map(([n, one, many]) => count(n, one, many));
}

/** What any record can have attached, which goes with it: the last phrases of every delete's review. */
export const ATTACHMENT_PHRASES: KindPhrases = [
  [["Citation"], "citation", "citations"],
  [["Reference"], "mention", "mentions"],
  [["ExternalId"], "outside ID", "outside IDs"],
  [["NoteAttachment"], "note", "notes"],
];

/** What goes with a deleted record, in the order of the review. Each model of a part has one phrase. */
const GOES: KindPhrases = [
  [["PlaceName"], "name", "names"],
  [["Version"], "version", "versions"],
  [["Passage"], "passage", "passages"],
  [["VersionPassage"], "place in the words", "places in the words"],
  [["Variant"], "variant", "variants"],
  [["VariantPassage"], "line of a variant", "lines of variants"],
  [["VersionBasis"], "link between versions", "links between versions"],
  [["WorkSinger"], "usual singer", "usual singers"],
  [["Credit"], "credit", "credits"],
  [["SuitePart"], "suite link", "suite links"],
  [["SourceWork"], "link between a source and a work", "links between sources and works"],
  [["SourceCreator"], "creator", "creators"],
  [["Period"], "period", "periods"],
  [["LineupEntry"], "member entry", "member entries"],
  [["PersonInstrument", "LineupInstrument"], "instrument", "instruments"],
  ...ATTACHMENT_PHRASES,
];

/**
 * What goes with the record, for example "2 versions", "3 citations". A note counts once for each
 * record it is on, as a show's delete counts it. A type with no phrase counts as "other records".
 */
export function recordGoesWords(parts: readonly Typed[]): string[] {
  const known = new Set(GOES.flatMap(([types]) => types));
  const words = countsByKind(GOES, parts);
  const other = parts.filter((p) => !known.has(p.type) && p.type !== "Note").length;
  return other > 0 ? [...words, count(other, "other record", "other records")] : words;
}

/**
 * The words of each link that blocks a delete, by the model and field that point at the record or
 * at one of its parts. `{n}` is the count, `{t}` the record it points at ("it", or a part such as
 * `version "Test words"`). A link with no phrase reads by its model's name.
 */
const BLOCKS: Readonly<Record<string, readonly [one: string, many: string]>> = {
  "Show.bandId": ["{n} show was played by {t}", "{n} shows were played by {t}"],
  "Show.placeId": ["{n} show took place at {t}", "{n} shows took place at {t}"],
  "Show.placeNameId": ["{n} show uses the name {t}", "{n} shows use the name {t}"],
  "Set.bandId": ["{n} set was played by {t}", "{n} sets were played by {t}"],
  "Segment.workId": ["{n} row plays {t}", "{n} rows play {t}"],
  "Segment.wordsFromWorkId": ["{n} row takes its words from {t}", "{n} rows take their words from {t}"],
  "Segment.tuneFromWorkId": ["{n} row takes its tune from {t}", "{n} rows take their tune from {t}"],
  "Segment.wordsVersionId": ["{n} row sings the words of {t}", "{n} rows sing the words of {t}"],
  "Segment.tuneVersionId": ["{n} row plays the tune of {t}", "{n} rows play the tune of {t}"],
  "Segment.deliveredById": ["{n} row of stage talk is by {t}", "{n} rows of stage talk are by {t}"],
  "Segment.transcribedById": ["{n} row was transcribed by {t}", "{n} rows were transcribed by {t}"],
  "PortionEntry.passageId": ["{n} row covers {t}", "{n} rows cover {t}"],
  "Rendition.passageId": ["{n} rendition is of {t}", "{n} renditions are of {t}"],
  "Appearance.passageId": ["{n} motif heard is {t}", "{n} motifs heard are {t}"],
  "SegmentVariant.variantId": ["{n} row ticks {t}", "{n} rows tick {t}"],
  "VocalEntry.personId": ["{n} vocal entry names {t}", "{n} vocal entries name {t}"],
  "VocalEntry.passageId": ["{n} vocal entry is on {t}", "{n} vocal entries are on {t}"],
  "LineupEntry.personId": ["{n} lineup entry names {t}", "{n} lineup entries name {t}"],
  "BillEntry.actPersonId": ["{n} bill row names {t}", "{n} bill rows name {t}"],
  "BillEntry.actBandId": ["{n} bill row names {t}", "{n} bill rows name {t}"],
  "Recording.taperId": ["{n} recording was taped by {t}", "{n} recordings were taped by {t}"],
  "Work.writtenForPersonId": ["{n} work was written for {t}", "{n} works were written for {t}"],
  "Work.writtenForBandId": ["{n} work was written for {t}", "{n} works were written for {t}"],
  "Work.placeWrittenId": ["{n} work was written at {t}", "{n} works were written at {t}"],
  "Work.displayVersionId": ["{n} work shows {t} by default", "{n} works show {t} by default"],
  "WorkSinger.personId": ["{n} work is usually sung by {t}", "{n} works are usually sung by {t}"],
  "Credit.personId": ["{n} credit names {t}", "{n} credits name {t}"],
  "Version.firstKnownFromId": ["{n} version is first known from {t}", "{n} versions are first known from {t}"],
  "Version.firstKnownFromBandId": ["{n} version is first known from {t}", "{n} versions are first known from {t}"],
  "Version.changedById": ["{n} version was changed by {t}", "{n} versions were changed by {t}"],
  "Version.wordsSourceId": ["{n} version takes its words from {t}", "{n} versions take their words from {t}"],
  "Variant.firstKnownFromId": ["{n} variant is first known from {t}", "{n} variants are first known from {t}"],
  "Variant.firstKnownFromBandId": ["{n} variant is first known from {t}", "{n} variants are first known from {t}"],
  "Variant.originId": ["{n} variant comes from {t}", "{n} variants come from {t}"],
  "Rendition.firstKnownFromId": ["{n} rendition is first known from {t}", "{n} renditions are first known from {t}"],
  "Rendition.firstKnownFromBandId": ["{n} rendition is first known from {t}", "{n} renditions are first known from {t}"],
  "Rendition.originId": ["{n} rendition comes from {t}", "{n} renditions come from {t}"],
  "SourceCreator.personId": ["{n} source names {t} as a creator", "{n} sources name {t} as a creator"],
  "Place.parentId": ["{n} place is inside {t}", "{n} places are inside {t}"],
  "Reference.toId": ["{n} mention on another record names {t}", "{n} mentions on other records name {t}"],
  "Reference.saidById": ["{n} mention was said by {t}", "{n} mentions were said by {t}"],
  "Citation.contributorId": ["{n} citation was given by {t}", "{n} citations were given by {t}"],
  "Citation.sourceId": ["{n} citation cites {t}", "{n} citations cite {t}"],
  "Changeset.contributorId": ["{n} saved change has {t} as its evidence", "{n} saved changes have {t} as their evidence"],
  "Changeset.sourceId": ["{n} saved change has {t} as its evidence", "{n} saved changes have {t} as their evidence"],
};

/** One group of records that block a delete: the same link to the same record. */
export interface BlockGroup {
  /** "Segment.workId": the model and field of the link. */
  link: string;
  /** What the link points at: "it" for the record itself, else a part, `version "Test words"`. */
  target: string;
  /** How many records block. */
  count: number;
  /** Where each one is, without repeats: the row, the show, the record it is on. */
  places: Array<{ name: string; href: string | null }>;
}

/** The refusal names at most this many places for each group; the admin's review links the same ones. */
export const BLOCK_PLACES_SHOWN = 5;

/** "12 rows play it", "1 mention on another record names version "Test words"". */
export function blockHead(group: Pick<BlockGroup, "link" | "target" | "count">): string {
  const [model] = group.link.split(".");
  const [one, many] = BLOCKS[group.link] ?? [`{n} ${model} record points at {t}`, `{n} ${model} records point at {t}`];
  return (group.count === 1 ? one : many).replace("{n}", String(group.count)).replace("{t}", group.target);
}

/** The places a group names, the first few, then "and N more". */
export function blockPlacesWords(group: Pick<BlockGroup, "places">): string {
  const shown = group.places.slice(0, BLOCK_PLACES_SHOWN).map((p) => p.name);
  const more = group.places.length - shown.length;
  return more > 0 ? `${shown.join("; ")}; and ${more} more` : shown.join("; ");
}

/**
 * The refusal of a delete with parts while records outside it point at it or at one of its parts:
 * `The work "Test Song" cannot be deleted: 12 rows play it (…). Move them to another record or
 * delete them first.` `name` is the record as `describeTarget` names it. Null when nothing blocks.
 */
export function recordInUseWords(name: string, groups: readonly BlockGroup[]): string | null {
  if (groups.length === 0) return null;
  const lines = groups.map((g) => `${blockHead(g)} (${blockPlacesWords(g)})`);
  return `The ${name} cannot be deleted: ${lines.join("; ")}. Move them to another record or delete them first.`;
}

/** The words of the delete button and the review's title: `Delete the work "Test Song"`. */
export const deleteRecordWords = (name: string): string => `Delete the ${name}`;

/** The opener in the editor, before the review is read: "Delete this work…". */
export const deleteThisWords = (noun: string): string => `Delete this ${noun}…`;

/** The line of a list after a delete: what went with it. `name` reads in a sentence: `the work "Test Song"`, "the show of …". */
export function deletedRecordWords(name: string, goes: readonly string[]): string {
  return `Deleted ${name}${goes.length > 0 ? `, with ${goes.join(", ")}` : ""}.`;
}
