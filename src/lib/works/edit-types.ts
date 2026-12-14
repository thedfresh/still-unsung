import type { Choice, DateText, PanelData, PanelDraft, PanelFields, SlugFields, Stored } from "@/lib/records/edit-types";
import type { WorkPerformance } from "@/lib/data/shows/work-performances";

/**
 * What the work editor reads and what its form holds, beyond the shared parts in
 * `src/lib/records/edit-types.ts`. Plain values: no database, no React. `WorkEditData` is the
 * stored work with its parts. `WorkDraft` is the text of the form.
 */

/** How a name of the work is used: shown on its page, found by search only, or a private match spelling (item 142). */
export type NameMark = "shown" | "search" | "spelling";

export interface NameRow {
  text: string;
  mark: NameMark;
}

export interface CreditRow extends Stored {
  personId: number | null;
  personLabel: string;
  roleId: number;
  /** The version the credit covers; null for the whole work or a passage (item 67). */
  versionId: number | null;
  /** The passage the credit covers; it also names this work (item 123). */
  passageId: number | null;
  /** AS_CREDITED or ATTRIBUTED. */
  kind: string;
  certainty: string;
}

/** A source (an album, a book) that carries the work: one `SourceWork` row, seen from the work. The order in the source is not edited here. */
export interface AppearanceRow extends Stored {
  sourceId: number | null;
  sourceLabel: string;
  /** The source's kind (album, book), for display; empty for none. */
  sourceKind: string;
  /** The version of this work the source carries; null for the work itself. */
  versionId: number | null;
  /** A track, a page or a date; empty for none. */
  place: string;
}

/** A default singer. A null person means "unknown": not Hunter, singer not known. */
export interface SingerRow extends Stored {
  personId: number | null;
  personLabel: string;
}

export interface WorkFields extends PanelFields, SlugFields {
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
}

/** Everything the form edits. */
export interface WorkDraft extends PanelDraft {
  fields: WorkFields;
  names: NameRow[];
  credits: CreditRow[];
  singers: SingerRow[];
  appearances: AppearanceRow[];
}

/** A suite's part, in the official order. Catalogue facts only: suites are shelved (item 143). */
export interface SuitePartFact {
  position: number;
  workId: number;
  title: string;
}

export interface WorkEditData extends PanelData {
  id: number;
  rev: number;
  /** The title, for the page heading. */
  title: string;
  draft: WorkDraft;
  suiteStructure: string | null;
  suiteParts: SuitePartFact[];
  /** The suites this work is a part of. */
  partOf: Choice[];
  /** The shows of the work's own page, with the years of the first and last that have a year (`workShowSpan`). */
  playedAt: { shows: number; first: number | null; last: number | null };
  /** The address of the Shows index filtered by the work. */
  playedAtHref: string;
  /** HSA-535: every segment of the work, oldest show first; each opens its segment panel beside the list. */
  performances: WorkPerformance[];
  /** The public page, or null when readers do not see the record. */
  publicHref: string | null;
  versions: Choice[];
  /** The versions a credit may cover, each named with tune or words. */
  creditVersions: Choice[];
  /** The passages of this work a credit may cover, named in words. */
  creditPassages: Choice[];
  workKinds: Choice[];
  creditRoles: Choice[];
}
