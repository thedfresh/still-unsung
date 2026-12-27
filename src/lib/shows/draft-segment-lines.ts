import type { ChangeLine } from "./draft";
import { pageRows, word, yesNo } from "@/lib/changes/draft-change";
import { BLANK_SEGMENT, isTalk, segmentValues, textOrNull, type SegmentDraft } from "./edit-edits";
import { SHOW_ON_PAGE_LABEL } from "./stage-talk";

/**
 * The lines of a segment in the review, and the fields of a new segment. Every field of the
 * opened row has one line (HSA-229). Pure functions: no database, no React.
 */

type Row = [string, string | null];

/** The lines a new segment always shows when they have a value, as before the opened row. */
const ALWAYS = new Set(["Work", "Delivery", "Extent", "Portion note", "Summary"]);

/** One line for each field of a segment, in the order of the opened row. Talk has no extent or portion. */
export function segmentRows(values: SegmentDraft, label: string | null, newWork = false): Row[] {
  const talk = isTalk(values, newWork);
  return [
    ["Work", label],
    ["How sure of the work", word(values.workCertainty)],
    ["Words from", values.wordsFrom?.label ?? null],
    ["How sure of where the words come from", word(values.wordsFromCertainty)],
    ["Tune from", values.tuneFrom?.label ?? null],
    ["How sure of where the tune comes from", word(values.tuneFromCertainty)],
    ["Version of the words", values.wordsVersion?.label ?? null],
    ["Version of the tune", values.tuneVersion?.label ?? null],
    ["Delivery", word(values.delivery)],
    ["Spoken by", values.deliveredBy?.label ?? null],
    ["How sure of who spoke it", word(values.deliveredByCertainty)],
    ["Played", word(values.playedCertainty)],
    ["Extent", talk ? null : word(values.extent)],
    ["Portion note", talk ? null : textOrNull(values.portionNote)],
    ["Cut at the start", yesNo(values.cutAtStart)],
    ["Cut at the end", yesNo(values.cutAtEnd)],
    ["Gaps", yesNo(values.hasGaps)],
    ["Runs into the next segment", yesNo(values.joinsNext)],
    ["Summary", textOrNull(values.summary)],
    ["Words as heard (private)", textOrNull(values.wordsAsHeard)],
    ["Transcribed by", values.transcribedBy?.label ?? null],
    ["Words may be shown publicly", yesNo(values.wordsPublic)],
    [SHOW_ON_PAGE_LABEL, yesNo(values.onShowPage)],
    ...pageRows(values),
  ];
}

const BLANK_ROWS = new Map(segmentRows(BLANK_SEGMENT, null));
const BLANK_VALUES = segmentValues(BLANK_SEGMENT);

/** The lines of a new segment: what has a value, and differs from a blank segment. */
export function newSegmentLines(values: SegmentDraft, label: string | null, newWork: boolean): ChangeLine[] {
  return segmentRows(values, label, newWork)
    .filter(([field, value]) => value !== null && (ALWAYS.has(field) || value !== BLANK_ROWS.get(field)))
    .map(([field, after]) => ({ field, before: null, after }));
}

/** The fields of a new segment: only those that differ from a blank segment, so the defaults stay the database's. */
export function newSegmentFields(values: SegmentDraft, newWork: boolean): Record<string, unknown> {
  return Object.fromEntries(Object.entries(segmentValues(values, newWork)).filter(([name, value]) => value !== null && value !== BLANK_VALUES[name]));
}
