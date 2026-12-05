import { isTalkSegment, TALK_VALUES } from "@/lib/counting/talk";
import { NEW_RECORD_PANEL_FIELDS } from "@/lib/data/visibility/filters";
import { dateTextOf } from "@/lib/partial-date";
import { panelValues } from "@/lib/records/panel-edits";
import type { PanelFields } from "@/lib/records/edit-types";
import type { EditSegment, EditSegmentDetails, ShowEditData } from "./edit-types";

/**
 * The shapes and small helpers the show editor's draft builds on. The edits themselves come
 * from `draft.ts`. Pure functions: no database, no React.
 */

/** One edit, in the shape of the shared admin save and the MCP tool (docs/CONVENTIONS.md, section 12). */
export interface Edit {
  op: "create" | "update" | "delete";
  type: string;
  id?: number;
  rev?: number;
  ref?: string;
  fields?: Record<string, unknown>;
  /** A delete that takes everything that hangs from the record: the save expands it (`expandEdits`). */
  withParts?: true;
}

/** The text of the show fields form. */
export interface ShowDraft {
  /** The one date box: `1980-02-04`, `1980-02`, `1980` or a range (`parseDateText`). */
  date: string;
  dateAsWritten: string;
  /** CONFIRMED when the "date not certain" tick is off. */
  dateCertainty: string;
  timeLabel: string;
  /** "20:30", or empty for no time. */
  scheduledTime: string;
  scheduledTimeCertainty: string;
  /** A whole number from 1, or empty. */
  orderOnDate: string;
  placeId: number | null;
  placeNameId: number | null;
  billedAs: string;
  bandId: number | null;
  showTypeId: number;
  status: string;
  /** The show's public mark (item 47). */
  publicMark: boolean;
  /** The show's page text (item 144): Markdown, empty for none. */
  pageText: string;
  /** How sure we are that Hunter performed, or that he did not (item 65). */
  hunterCertainty: string;
  placeCertainty: string;
  statusCertainty: string;
  /** The event's name, or empty for none (item 147). */
  eventName: string;
  /** The event's kind; null for none. The save keeps a kind only with a name (rule 10). */
  eventKindId: number | null;
}

export function draftOfShow(show: ShowEditData): ShowDraft {
  const { facts } = show;
  const span = {
    start: { year: show.year, month: show.month, day: show.day },
    end: facts.endYear === null ? null : { year: facts.endYear, month: facts.endMonth, day: facts.endDay },
  };
  return {
    date: dateTextOf(span),
    dateAsWritten: show.dateAsWritten ?? "",
    dateCertainty: facts.dateCertainty,
    timeLabel: facts.timeLabel ?? "",
    scheduledTime: facts.scheduledTime ?? "",
    scheduledTimeCertainty: facts.scheduledTimeCertainty,
    orderOnDate: facts.orderOnDate?.toString() ?? "",
    placeId: show.place?.id ?? null,
    placeNameId: show.placeNameId,
    billedAs: show.billedAs ?? "",
    bandId: show.band?.id ?? null,
    showTypeId: facts.showTypeId,
    status: show.status,
    publicMark: facts.publicMark,
    pageText: facts.pageText,
    hunterCertainty: facts.hunterCertainty,
    placeCertainty: facts.placeCertainty,
    statusCertainty: facts.statusCertainty,
    eventName: facts.eventName ?? "",
    eventKindId: facts.eventKindId,
  };
}

export const textOrNull = (text: string) => (text.trim() === "" ? null : text.trim());

/** Where a new segment goes: the end of the set, or before or after a segment (a set is a flat list, item 148). */
export type Placement = { kind: "end" } | { kind: "before"; key: string } | { kind: "after"; key: string };

/**
 * The fields of a segment form. A blank work is an unknown song (or talk). The opened row sets
 * all of them (HSA-229); the lineup, mentions and citations are elsewhere. The page text and the
 * public mark (`PanelFields`) are in the row's record footer.
 */
export interface SegmentDraft extends Omit<EditSegmentDetails, "wordsAsHeard">, PanelFields {
  workId: number | null;
  delivery: string;
  extent: string;
  joinsNext: boolean;
  portionNote: string;
  summary: string;
  cutAtStart: boolean;
  cutAtEnd: boolean;
  hasGaps: boolean;
  wordsAsHeard: string;
}

export const isSpoken = (delivery: string) => delivery === "SPOKEN";

/**
 * Talk: a spoken segment with no work (`isTalkSegment`, item 37). Its form hides the extent and
 * portion. `newWork`: the save makes the segment's work, so it is not talk.
 */
export const isTalk = (draft: Pick<SegmentDraft, "delivery" | "workId">, newWork = false) => !newWork && isTalkSegment(draft);

export function draftOfSegment(segment: EditSegment): SegmentDraft {
  return {
    workId: segment.workId,
    delivery: segment.delivery ?? "",
    extent: segment.extent,
    joinsNext: segment.joinsNext,
    portionNote: segment.portionNote ?? "",
    summary: segment.summary ?? "",
    cutAtStart: segment.cutAtStart,
    cutAtEnd: segment.cutAtEnd,
    hasGaps: segment.hasGaps,
    ...segment.details,
    wordsAsHeard: segment.details.wordsAsHeard ?? "",
    pageText: segment.pageText,
    publicMark: segment.publicMark,
  };
}

/** The other facts of a new segment: all confirmed, no other works, Robert Hunter by default, no words. */
export const BLANK_DETAILS: EditSegmentDetails = {
  playedCertainty: "CONFIRMED",
  workCertainty: "CONFIRMED",
  wordsFrom: null,
  wordsFromCertainty: "CONFIRMED",
  tuneFrom: null,
  tuneFromCertainty: "CONFIRMED",
  wordsVersion: null,
  tuneVersion: null,
  deliveredBy: null,
  deliveredByCertainty: "CONFIRMED",
  wordsAsHeard: null,
  transcribedBy: null,
  wordsPublic: false,
};

export const BLANK_SEGMENT: SegmentDraft = {
  workId: null,
  delivery: "",
  extent: "COMPLETE",
  joinsNext: false,
  portionNote: "",
  summary: "",
  cutAtStart: false,
  cutAtEnd: false,
  hasGaps: false,
  ...BLANK_DETAILS,
  wordsAsHeard: "",
  ...NEW_RECORD_PANEL_FIELDS,
};

/**
 * The stored values of a segment draft. Talk keeps no extent or portion: the form hides them, so
 * the save ignores them. `newWork`: the save makes the segment's work, so it is not talk.
 */
export function segmentValues(draft: SegmentDraft, newWork = false): Record<string, unknown> {
  const talk = isTalk(draft, newWork);
  return {
    workId: draft.workId,
    workCertainty: draft.workCertainty,
    wordsFromWorkId: draft.wordsFrom?.id ?? null,
    wordsFromCertainty: draft.wordsFromCertainty,
    tuneFromWorkId: draft.tuneFrom?.id ?? null,
    tuneFromCertainty: draft.tuneFromCertainty,
    wordsVersionId: draft.wordsVersion?.id ?? null,
    tuneVersionId: draft.tuneVersion?.id ?? null,
    delivery: draft.delivery === "" ? null : draft.delivery,
    deliveredById: draft.deliveredBy?.id ?? null,
    deliveredByCertainty: draft.deliveredByCertainty,
    playedCertainty: draft.playedCertainty,
    extent: talk ? TALK_VALUES.extent : draft.extent,
    cutAtStart: draft.cutAtStart,
    cutAtEnd: draft.cutAtEnd,
    hasGaps: draft.hasGaps,
    joinsNext: draft.joinsNext ? "RUNS_INTO" : "STOPS",
    portionNote: talk ? TALK_VALUES.portionNote : textOrNull(draft.portionNote),
    summary: textOrNull(draft.summary),
    // Verbatim: kept as typed, but only blanks is no words.
    wordsAsHeard: draft.wordsAsHeard.trim() === "" ? null : draft.wordsAsHeard,
    transcribedById: draft.transcribedBy?.id ?? null,
    wordsPublic: draft.wordsPublic,
    // The page text and the public mark, named as the shared panel names them.
    ...panelValues(draft),
  };
}

export const SUMMARY_LIMIT = 300;
