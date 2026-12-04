import type { Choice, PanelData, PanelDraft, PanelFields, Stored } from "@/lib/records/edit-types";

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
  /** How many shows each stored name carries (a show with no name of its own is not counted). Read-only. */
  namesUsed: Array<{ nameId: number; shows: number }>;
  /** The shows at the place and inside it, and the address of their list. Read-only. */
  showCount: number;
  showsHref: string;
  /** The shows attached to this place itself, and the address of their list. Read-only. */
  directCount: number;
  directHref: string;
}
