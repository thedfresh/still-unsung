/**
 * What the work editor reads and what its form holds. Plain values: no database, no React.
 * `WorkEditData` is the stored work with its parts. `WorkDraft` is the text of the form.
 */

export interface Choice {
  id: number;
  label: string;
}

/** How a name of the work is used: shown on its page, found by search only, or a private match spelling (item 142). */
export type NameMark = "shown" | "search" | "spelling";

export interface NameRow {
  text: string;
  mark: NameMark;
}

/** A row that exists in the database, or is new (`id` null). `removed` marks it for deletion. */
interface Stored {
  key: string;
  id: number | null;
  rev: number;
  removed: boolean;
}

export interface CreditRow extends Stored {
  personId: number | null;
  personLabel: string;
  roleId: number;
  /** AS_CREDITED or ATTRIBUTED. */
  kind: string;
  certainty: string;
}

/** A default singer. A null person means "unknown": not Hunter, singer not known. */
export interface SingerRow extends Stored {
  personId: number | null;
  personLabel: string;
}

export interface NoteRow extends Stored {
  /** The attachment of the note to this work; null for a new note. */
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

/** A work's date, written, in the shared shape (items 57, 93). */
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

export interface WorkFields {
  title: string;
  titleStatus: string;
  workKindId: number;
  traditional: boolean;
  /** A delivery name, or empty for none. */
  defaultDelivery: string;
  writtenForBandId: number | null;
  writtenForBandLabel: string;
  writtenForPersonId: number | null;
  writtenForPersonLabel: string;
  writtenForCertainty: string;
  date: DateText;
  placeWrittenId: number | null;
  placeWrittenLabel: string;
  timeWritten: string;
  displayVersionId: number | null;
  pageText: string;
  /** Whether readers see the work. */
  publicMark: boolean;
}

/** Everything the form edits. */
export interface WorkDraft {
  fields: WorkFields;
  names: NameRow[];
  credits: CreditRow[];
  singers: SingerRow[];
  notes: NoteRow[];
  citations: CitationRow[];
  externalIds: ExternalIdRow[];
  references: ReferenceRow[];
}

/** A suite's part, in the official order. Catalogue facts only: suites are shelved (item 143). */
export interface SuitePartFact {
  position: number;
  workId: number;
  title: string;
}

export interface WorkEditData {
  id: number;
  rev: number;
  /** The title, for the page heading. */
  title: string;
  draft: WorkDraft;
  suiteStructure: string | null;
  suiteParts: SuitePartFact[];
  /** The suites this work is a part of. */
  partOf: Choice[];
  /** How many shows played the work, and the address of the list of those shows. */
  playedAtShows: number;
  playedAtHref: string;
  versions: Choice[];
  workKinds: Choice[];
  creditRoles: Choice[];
  linkSystems: Choice[];
  referenceKinds: Choice[];
  /** The work's old public addresses. Read-only. */
  oldAddresses: string[];
  /** Links in notes and guide pages that point at the work, as text. Read-only. */
  backlinks: string[];
  /** The changes that touched the work, newest first. Read-only; each may be undone. */
  changes: Array<{ changesetId: number; summary: string; when: string; action: string }>;
}
