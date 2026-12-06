import type { Choice, CitationRow, NoteRow, PanelData, PanelDraft, PanelFields, Stored } from "@/lib/records/edit-types";

/**
 * What the place editor reads and what its form holds, beyond the shared parts in
 * `src/lib/records/edit-types.ts`. Plain values: no database, no React.
 */

export interface PlaceFields extends PanelFields {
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
  shows: number;
  /** The year of the earliest and of the latest show that has a year; null when none has one. */
  firstYear: number | null;
  lastYear: number | null;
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
  draft: PlaceDraft;
  kindChoices: Choice[];
  /** The places above this one, nearest first. Read-only. */
  chain: string[];
  /** The places directly inside this one, with their kind. Read-only. */
  inside: string[];
  /** How many shows each stored name carries, and their first and last year (a show with no name of its own is not counted). Read-only. */
  namesUsed: PlaceNameUse[];
  /** The shows at the place and inside it, and the address of their list. Read-only. */
  showCount: number;
  showsHref: string;
  /** The shows attached to this place itself, and the address of their list. Read-only. */
  directCount: number;
  directHref: string;
}
