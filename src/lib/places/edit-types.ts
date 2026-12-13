import type { Choice, CitationRow, NoteRow, PanelData, PanelDraft, PanelFields, SlugFields, Stored } from "@/lib/records/edit-types";

/**
 * What the place editor reads and what its form holds, beyond the shared parts in
 * `src/lib/records/edit-types.ts`. Plain values: no database, no React.
 */

export interface PlaceFields extends PanelFields, SlugFields {
  /** The ID of the place kind as text; empty for no kind. */
  placeKindId: string;
}

/** One name of the place (item 81). The highest position is the latest name. */
export interface PlaceNameRow extends Stored {
  name: string;
  position: number;
  /** The name's own notes and citations: a name is its own record. A new name has none until it is saved. */
  notes: NoteRow[];
  citations: CitationRow[];
}

/** What the shows say about one stored name. Derived from the shows, never typed. */
export interface PlaceNameUse {
  nameId: number;
  /** Every show that has the name. For the latest name it includes the shows with no name of their own (`nameUse`). */
  shows: number;
  /** Of `shows`, the ones with no name of their own. */
  unnamed: number;
  /** The year of the earliest and of the latest show that has a year; null when none has one. */
  firstYear: number | null;
  lastYear: number | null;
  /** What a delete of the name would also take, and so blocks it: its outside IDs and the mentions of it. */
  outsideIds: number;
  mentionedOn: string[];
}

export interface PlaceDraft extends PanelDraft {
  fields: PlaceFields;
  /** The place this one sits inside; null for none (a country, or a place with no known parent). */
  parentId: number | null;
  parentLabel: string;
  /** The names in order, oldest first. */
  names: PlaceNameRow[];
}

export interface PlaceEditData extends PanelData {
  id: number;
  rev: number;
  /** The latest name, for the page heading. */
  name: string;
  /** The public page, or null when readers do not see the record. */
  publicHref: string | null;
  /** The places just before and after this one in the places list's order; null at an end. */
  neighbours: { previous: Choice | null; next: Choice | null };
  draft: PlaceDraft;
  kindChoices: Choice[];
  /** The places above this one, nearest first. Read-only. */
  chain: string[];
  /** The places directly inside this one, with their kind. Read-only. */
  inside: string[];
  /** How many shows each stored name carries, and their first and last year (a show with no name of its own counts under the latest name). Read-only. */
  namesUsed: PlaceNameUse[];
  /** The shows at the place and inside it, and the address of their list. Read-only. */
  showCount: number;
  showsHref: string;
  /** The shows attached to this place itself, and the address of their list. Read-only. */
  directCount: number;
  directHref: string;
}
