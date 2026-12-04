import { dateTextOf } from "@/lib/partial-date";
import type { EditSegment, ShowEditData } from "./edit-types";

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
  /** How sure we are that Hunter performed, or that he did not (item 65). */
  hunterCertainty: string;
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
    hunterCertainty: facts.hunterCertainty,
  };
}

export const textOrNull = (text: string) => (text.trim() === "" ? null : text.trim());

/** Where a new segment goes: the end of the set, or before or after a segment (a set is a flat list, item 148). */
export type Placement = { kind: "end" } | { kind: "before"; key: string } | { kind: "after"; key: string };

export function parsePlacement(value: string): Placement {
  const at = value.indexOf(":");
  const kind = at < 0 ? value : value.slice(0, at);
  const key = at < 0 ? "" : value.slice(at + 1);
  return kind === "after" && key !== "" ? { kind, key } : { kind: "end" };
}

/** The fields of a segment form. A blank work is an unknown song (or talk). */
export interface SegmentDraft {
  workId: number | null;
  delivery: string;
  extent: string;
  joinsNext: boolean;
  portionNote: string;
  summary: string;
}

/** A spoken segment has no extent or portion to state, so its form hides them (item 37). */
export const isSpoken = (delivery: string) => delivery === "SPOKEN";

export function draftOfSegment(segment: EditSegment): SegmentDraft {
  return {
    workId: segment.workId,
    delivery: segment.delivery ?? "",
    extent: segment.extent,
    joinsNext: segment.joinsNext,
    portionNote: segment.portionNote ?? "",
    summary: segment.summary ?? "",
  };
}

export const BLANK_SEGMENT: SegmentDraft = { workId: null, delivery: "", extent: "COMPLETE", joinsNext: false, portionNote: "", summary: "" };

/** A spoken segment keeps no extent or portion: the form hides them, so the save ignores them. */
export function segmentValues(draft: SegmentDraft): Record<string, unknown> {
  const spoken = isSpoken(draft.delivery);
  return {
    workId: draft.workId,
    delivery: draft.delivery === "" ? null : draft.delivery,
    extent: spoken ? "COMPLETE" : draft.extent,
    joinsNext: draft.joinsNext ? "RUNS_INTO" : "STOPS",
    portionNote: spoken ? null : textOrNull(draft.portionNote),
    summary: textOrNull(draft.summary),
  };
}

export const SUMMARY_LIMIT = 300;
