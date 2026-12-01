/** What the show editor page reads, as plain values for the editor. Types only. */
import type { LegacyPart } from "./legacy-view";

export interface EditChoice {
  id: number;
  label: string;
}

export interface EditSegment {
  id: number;
  rev: number;
  parentId: number | null;
  sortKey: string;
  /** How deep it sits: 0 for a top-level segment. */
  depth: number;
  /** The position as shown: "1", "1.1", "2". */
  number: string;
  workId: number | null;
  workTitle: string | null;
  delivery: string | null;
  extent: string;
  joinsNext: boolean;
  portionNote: string | null;
  summary: string | null;
  /** The work's default delivery, to tell what differs from it. */
  workDefaultDelivery: string | null;
  cutAtStart: boolean;
  cutAtEnd: boolean;
  hasGaps: boolean;
  /** Read-only facts for the row's chips. They are edited elsewhere. */
  guests: string[];
  /** The lead singer set on this segment: a name, "unknown", or null when none is recorded. */
  leadSinger: string | null;
  lyrics: SegmentLyrics;
  /** Every record that hangs from the segment. A delete of the segment deletes them too. */
  attached: EditAttached[];
}

/** One record that hangs from a segment: a delete of the segment deletes it in the same save. */
export interface EditAttached {
  /** The record type, as the shared save names it. */
  type: string;
  id: number;
  /** The version, for a type that has one (every type here but NoteAttachment). */
  rev?: number;
}

/** The lyrics of a segment, as labels: passages sung, motifs heard and new words. Read-only. */
export interface SegmentLyrics {
  passages: string[];
  motifs: string[];
  newWords: string[];
}

export interface EditSet {
  id: number;
  rev: number;
  position: number;
  setTypeId: number;
  setTypeName: string;
  /** The set's own band, when it differs from the show's. */
  band: EditChoice | null;
  /** Why the setlist is incomplete, or null when nothing is claimed. */
  incompleteReasonId: number | null;
  /** In reading order: a container comes before its children. */
  segments: EditSegment[];
}

export interface EditBillEntry {
  id: number;
  rev: number;
  position: number;
  role: string;
  certainty: string;
  /** The act's name. */
  actName: string;
  /** The admin page of the act (a band or a person), or null. */
  actHref: string | null;
}

export interface EditNote {
  /** The note and its link to this show. */
  noteId: number;
  noteRev: number;
  attachmentId: number;
  body: string;
  isPublic: boolean;
  /** How many other records the note is attached to. */
  alsoAttachedTo: number;
}

export interface EditPlace {
  id: number;
  label: string;
  /** The place's names, in position order. */
  names: EditChoice[];
}

export interface ShowEditData {
  id: number;
  rev: number;
  title: string;
  year: number | null;
  month: number | null;
  day: number | null;
  dateAsWritten: string | null;
  place: EditPlace | null;
  placeNameId: number | null;
  billedAs: string | null;
  band: EditChoice | null;
  status: string;
  bill: EditBillEntry[];
  sets: EditSet[];
  notes: EditNote[];
  setTypes: EditChoice[];
  incompleteReasons: EditChoice[];
  /** The kind a new work starts with: "Song" when the list has it, else the first kind. */
  defaultWorkKindId: number | null;
  /** The public page of the show, when it has one. */
  publicHref: string | null;
  /** The old site's data for the show, read-only; null when it has none. */
  legacy: LegacyPart[] | null;
}
