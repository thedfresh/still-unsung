import { citationAspect, DATE_RANGE_TYPES, dateRangeOrder, dateValidity, entityKinds, noteAttached, placeTree } from "./record-rules.ts";
import { oneSpeaker, segmentParts, segmentSortKeys, setPositions } from "./set-rules.ts";
import { billPositions, eventKindNeedsName, orderOnDate, showPlaceName, slugsFollowRule } from "./show-rules.ts";
import { passageLabels, passageWork, renditionDescription, variantTicks } from "./lyrics-rules.ts";
import type { RuleDb, SaveRule, Scope, Violation } from "./types.ts";
import { duplicateVocals, duplicateWorkSingers } from "./vocal-rules.ts";
import { contentVersionWork, creditPassage, versionWordsFrom, workNames } from "./work-rules.ts";

/**
 * The rules every save enforces (rule 24 for citation aspects, rule 25 for date ranges, rule 26 for dates that can be, rule 27 for where a version's words are taken from, and rules 28 to 32 for the lyrics, HSA-367, rule 33 for a version in use, HSA-369, rule 34 for the labels of a work's passages, HSA-370, rule 35 for a variant in use, HSA-371, and rule 36 for a show that records outside it point at, HSA-393, rule 37 for a vocal entry written twice, rule 38 for a default singer written twice on a work, HSA-459, and rule 39 for a content version of another work, HSA-455), each written once. A rule with a `check`
 * reads the stored records: the save runs it on the records it touched, before it commits, and
 * the report runs it on everything. A rule held elsewhere names where (`heldBy`): the edits are
 * refused before anything is written, or the database refuses the row.
 */
export const SAVE_RULES: readonly SaveRule[] = [
  { number: 1, text: "The record's version is the one the edit read.", reads: [], heldBy: "the save (findConflicts and the version check in writeEdits)" },
  { number: 2, text: "Every fact record has an entity row of its own kind, and is deleted through it.", reads: [], check: entityKinds, heldBy: "the save writes and deletes the two together" },
  { number: 3, text: "A delete leaves nothing pointing at the record.", reads: [], heldBy: "the save (findAttached) and the database (every link refuses a delete)" },
  { number: 4, text: "The save names its evidence, or says own knowledge.", reads: [], heldBy: "the save (parseEvidence) and the database (changesets_evidence_check)" },
  { number: 5, text: "Two shows with the same date and time each have an order on the date, and the orders differ.", reads: ["Show"], check: orderOnDate },
  { number: 6, text: "A show with a place uses one of the place's names; a new show takes its main name.", reads: ["Show"], check: showPlaceName, heldBy: "the database keeps the name the place's own (a compound key)" },
  { number: 7, text: "A show has a show type.", reads: [], heldBy: "the database (the show type is required)" },
  { number: 8, text: "A slug follows its rule, and its old address is kept.", reads: [], check: slugsFollowRule, heldBy: "the save sets every slug (followSlug, keepOldPath); an undo brings back the old one" },
  { number: 9, text: "Sets in a show have distinct positions; a show's one main set has the type Set.", reads: ["Show"], check: setPositions, heldBy: "the database (the unique key sets_showId_position_key, checked at the end of a save)" },
  { number: 10, text: "An event kind is set only on a show that has an event name.", reads: ["Show"], check: eventKindNeedsName },
  { number: 11, text: "A set is a flat list: its segments have distinct sort keys, and none sits inside another.", reads: ["Set"], check: segmentSortKeys, heldBy: "a segment has no parent column; the database (the unique key segments_setId_sortKey_key, checked at the end of a save)" },
  { number: 12, text: "A talk segment names at most one speaker.", reads: ["Segment"], check: oneSpeaker },
  { number: 13, text: "What hangs from a segment belongs to its work; a rendition's time is an entry of its own passage; an appearance points at a motif.", reads: ["Segment"], check: segmentParts },
  { number: 14, text: "A segment's summary is 300 characters or less.", reads: [], heldBy: "the edits (parseEdits) and the database (a 300-character column)" },
  { number: 15, text: "A lineup entry sits at exactly one level; member dates are only on a band's entries.", reads: [], heldBy: "the database (lineup_entries_one_level_check, lineup_entries_dates_band_only_check)" },
  { number: 16, text: "A bill row belongs to a show and names exactly one act; positions on a bill are distinct.", reads: ["Show"], check: billPositions, heldBy: "the database (the show is required; bill_entries_one_act_check; the unique key bill_entries_showId_position_key, checked at the end of a save)" },
  { number: 17, text: "A credit on a passage names the passage's own work.", reads: ["Credit", "Passage"], check: creditPassage },
  { number: 18, text: "A work's shown other names are among its other names; a match spelling belongs to one work; a display version is a version of that work.", reads: ["Work"], check: workNames },
  {
    number: 19,
    text: "No place sits inside itself; a place keeps a name; a name a show uses cannot be removed; a place's main name is one of its own names.",
    reads: ["Place", "PlaceName"],
    check: placeTree,
    heldBy: "the database refuses to delete a name a show uses or a place's main name",
  },
  { number: 20, text: "A note is attached to at least one record.", reads: ["Note"], check: noteAttached },
  { number: 21, text: "A list value in use cannot be deleted.", reads: [], heldBy: "the save (findAttached) and the database (every link refuses a delete)" },
  { number: 22, text: "A source linked to Zotero keeps its creators and date as Zotero gave them. The site owns its title (item 205).", reads: [], heldBy: "the save (linkedSourceRefusal for the date, linkedCreatorRefusal for the creators)" },
  { number: 23, text: "An agent cannot change users, tokens, changesets, a read-only field or a list value, and cannot merge. A call has no cap on its edits.", reads: [], heldBy: "the edits (parseEdits, content-access)" },
  { number: 24, text: "A citation's aspect fits the kind of record it cites: a show, a set or a segment.", reads: ["Citation"], check: citationAspect },
  { number: 25, text: "A record's date range ends after its whole start: no one-day range, no end before the start.", reads: Object.keys(DATE_RANGE_TYPES), check: dateRangeOrder },
  { number: 26, text: "A record's date is a real date: a real calendar day, a year from 1, and a show's order on the date from 1.", reads: Object.keys(DATE_RANGE_TYPES), check: dateValidity },
  { number: 27, text: "A version's words are taken from a book that it names, or from his performances with no book or page; only a words version says so.", reads: ["Version"], check: versionWordsFrom },
  { number: 28, text: "A row ticks only variants of its words version; a row whose words version is not determined ticks none.", reads: ["Segment", "Variant"], check: variantTicks },
  { number: 29, text: "A variant changes version only while no row ticks it.", reads: [], heldBy: "the save (variantMoves, after every edit, on each variant whose version changed)" },
  { number: 30, text: "A rendition has a description.", reads: ["Rendition"], check: renditionDescription },
  { number: 31, text: "The passage at a place of a version, and a passage a variant changes, belong to the version's work.", reads: ["VersionPassage", "VariantPassage", "Version", "Variant", "Passage"], check: passageWork },
  { number: 32, text: "A passage that a row uses cannot be deleted; the refusal lists each row.", reads: [], heldBy: "the save (findAttached, through rowsUsingPassage) and the database (every link refuses a delete)" },
  { number: 33, text: "A version that a row, a place or a variant uses cannot be deleted, with its parts or without, unless its work is deleted in the same save.", reads: [], heldBy: "the save (versionInUseRefusal, in the expansion of a delete with parts; findAttached for a plain delete) and the database (every link refuses a delete)" },
  { number: 34, text: "The passages of one work have distinct labels, compared trimmed and ignoring case.", reads: ["Passage"], check: passageLabels },
  { number: 35, text: "A variant that a row ticks cannot be deleted; the refusal lists each row.", reads: [], heldBy: "the save (findAttached, through rowsTickingVariant) and the database (every link refuses a delete)" },
  {
    number: 36,
    text: "A show is not deleted with its parts while a citation or a mention on a record outside it, or a saved change as its evidence, names the show or a record of it; the refusal names each by where it is.",
    reads: [],
    heldBy: "the save (showInUseRefusal, in the expansion of a delete with parts)",
  },
  { number: 37, text: "A segment lists the same person in the same role on the same part (the whole row, one passage or one description) once.", reads: ["Segment"], check: duplicateVocals },
  { number: 38, text: "A work lists the same default singer once.", reads: ["Work"], check: duplicateWorkSingers },
  { number: 39, text: "A content row of a source names a version of its own work, or none.", reads: ["SourceWork"], check: contentVersionWork },
];

/** True when the save touched a record of a type the rule reads. */
function applies(rule: SaveRule, scope: Scope): boolean {
  return scope === "all" || rule.reads.some((type) => (scope.related.get(type)?.length ?? 0) > 0);
}

/** Every break of every rule with a check, within the scope. */
export async function checkRules(db: RuleDb, scope: Scope): Promise<Violation[]> {
  const out: Violation[] = [];
  for (const rule of SAVE_RULES) {
    if (rule.check && applies(rule, scope)) out.push(...(await rule.check(db, scope)));
  }
  return out;
}

/** One rule in the whole-database report. */
export interface RuleReportRow {
  number: number;
  text: string;
  heldBy: string | null;
  /** Null when the rule has no check on stored records. */
  breaks: Violation[] | null;
}

/** The whole-database report: every rule over every record, with its breaks. */
export async function ruleReport(db: RuleDb): Promise<RuleReportRow[]> {
  const rows: RuleReportRow[] = [];
  for (const rule of SAVE_RULES) {
    rows.push({ number: rule.number, text: rule.text, heldBy: rule.heldBy ?? null, breaks: rule.check ? await rule.check(db, "all") : null });
  }
  return rows;
}

/** The report as Markdown lines, for the import's report: each rule, its count and the first breaks. */
export function reportLines(rows: readonly RuleReportRow[], shown = 20): string[] {
  const lines: string[] = [];
  for (const row of rows) {
    if (row.breaks === null) {
      lines.push(`- Rule ${row.number}: ${row.text} Held by ${row.heldBy}.`);
      continue;
    }
    lines.push(`- Rule ${row.number}: ${row.text} **${row.breaks.length === 0 ? "No breaks" : `${row.breaks.length} breaks`}.**`);
    for (const broken of row.breaks.slice(0, shown)) lines.push(`  - ${broken.message}`);
    if (row.breaks.length > shown) lines.push(`  - … ${row.breaks.length - shown} more`);
  }
  return lines;
}
