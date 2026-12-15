import type { Choice, CitationRow, FrameData, NoteRow, PanelData, PanelDraft, PanelFields, SlugFields, Stored } from "@/lib/records/edit-types";
import type { ListCardFacts } from "@/lib/records/list-card";

/**
 * What the place editor reads and what its form holds, beyond the shared parts in
 * `src/lib/records/edit-types.ts`. Plain values: no database, no React.
 */

export interface PlaceFields extends PanelFields, SlugFields {
  /** The ID of the place kind as text; empty for no kind. */
  placeKindId: string;
}

/** One name of the place (item 81). The highest position is the latest name; the main name is the draft's `mainNameId`, else the latest (item 194). */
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
  /** Every show that has the name. For the main name it includes the shows with no name of their own (`nameUse`). */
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
  /** The stored name the curator marked as the main name (item 194); null for no mark: the latest name is the main name. */
  mainNameId: number | null;
}

export interface PlaceEditData extends PanelData, FrameData {
  id: number;
  rev: number;
  /** The main name, for the page heading. */
  name: string;
  draft: PlaceDraft;
  kindChoices: Choice[];
  /** The places above this one, nearest first. Read-only. */
  chain: string[];
  /** The places directly inside this one, with their kind. Read-only. */
  inside: string[];
  /** How many shows each stored name carries, and their first and last year (a show with no name of its own counts under the main name). Read-only. */
  namesUsed: PlaceNameUse[];
  /** The stored names that readers do not see: the site shows the main name of the others (HSA-541). Read-only. */
  privateNameIds: number[];
  /** The shows at the place and inside it, and the address of their list. Read-only. */
  showCount: number;
  showsHref: string;
  /** The shows attached to this place itself, and the address of their list. Read-only. */
  directCount: number;
  directHref: string;
  /** The list card (HSA-537): the kind line, the line under the name, the shows here and the places inside. */
  card: PlaceCardFacts;
}

/** A place's list card (HSA-537). */
export type PlaceCardFacts = ListCardFacts;
