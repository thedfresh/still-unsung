/**
 * What every record editor reads and what its form holds for the parts they share: the choice
 * lists, the shared panel (page text, public mark, notes, citations, outside IDs, references) and
 * the partial date. Plain values: no database, no React.
 */

export interface Choice {
  id: number;
  label: string;
}

/** A row that exists in the database, or is new (`id` null). `removed` marks it for deletion. */
export interface Stored {
  key: string;
  id: number | null;
  rev: number;
  removed: boolean;
}

export interface NoteRow extends Stored {
  /** The attachment of the note to this record; null for a new note. */
  attachmentId: number | null;
  body: string;
  /** Whether readers see the note. */
  publicMark: boolean;
  /** How many other records use the same note. An edit changes it there too. */
  alsoAttachedTo: number;
}

export interface CitationRow extends Stored {
  /** Empty: the whole record. */
  aspect: string;
  kind: "source" | "recording" | "contributor";
  /** The ID of the source, recording or contributor, as typed. */
  target: string;
  targetLabel: string;
  place: string;
  /** The date it was cited, `YYYY-MM-DD`, or empty (HSA-355). */
  citedOn: string;
  /** PRIVATE: a short excerpt, the sentence as written (HSA-355). */
  excerpt: string;
  note: string;
}

export interface ExternalIdRow extends Stored {
  linkSystemId: number;
  value: string;
}

export interface ReferenceRow extends Stored {
  /** The `entities` ID the reference points at, as typed. */
  target: string;
  targetLabel: string;
  referenceKindId: number;
  certainty: string;
  note: string;
}

/** A partial date, written, in the shared shape (items 57, 93). */
export interface DateText {
  year: string;
  month: string;
  day: string;
  endYear: string;
  endMonth: string;
  endDay: string;
  asWritten: string;
  certainty: string;
}

/** The two fields of the record's own `entities` row that the shared panel edits. */
export interface PanelFields {
  pageText: string;
  /** Whether readers see the record. */
  publicMark: boolean;
}

/** The address of a work, person, place, band or source (item 175). A kept draft from before this field has none. */
export interface SlugFields {
  slug?: string;
}

/** The part of every editor's draft that the shared panel edits. */
export interface PanelDraft {
  fields: PanelFields;
  notes: NoteRow[];
  citations: CitationRow[];
  externalIds: ExternalIdRow[];
  references: ReferenceRow[];
}

/** One past change of a record, one line: when, what it said, and what it did to the record. */
export interface ChangeLine {
  changesetId: number;
  /** The date it was applied, `1978-05-23`. */
  when: string;
  summary: string;
  /** "created", "changed" or "deleted". */
  action: string;
}

/** What the record frame's header reads of a record (HSA-449): its public page, and the records beside it in its list's order. */
export interface FrameData {
  /** The public page, or null when readers do not see the record. */
  publicHref: string | null;
  /** The records just before and after this one in the list's order; null at an end. */
  neighbours: { previous: Choice | null; next: Choice | null };
}

/** The lists the shared panel picks from, and what it shows and does not change. */
export interface PanelData {
  linkSystems: Choice[];
  referenceKinds: Choice[];
  /** The aspects a citation of this kind of record may name, as stored value and words. */
  aspects: Array<[string, string]>;
  /** The record's old public addresses. Read-only. */
  oldAddresses: string[];
  /** Links in notes and guide pages that point at the record, as text. Read-only. */
  backlinks: string[];
  /** The changes that touched the record, newest first. Read-only; each may be undone. */
  changes: ChangeLine[];
}
