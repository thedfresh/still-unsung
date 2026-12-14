import type { PanelFields } from "@/lib/records/edit-types";
import type { FirstKnown, Picked } from "./draft";

/**
 * The shapes of a variant on the lyric page (HSA-371): in the draft, and as the page reads it.
 * `draft.ts` re-exports them. Types only.
 */

/** How a variant treats a passage (`PassageChange`, items 60, 75). */
export type PassageChange = "CHANGED" | "ADDED" | "LEFT_OUT";

/** One passage a variant changes, adds or leaves out (`VariantPassage`), with its words. */
export interface VariantPassageDraft {
  /** `vpas-<id>`, or `vpas-new<n>`. */
  key: string;
  id: number | null;
  rev: number;
  /** The key of the passage; null while a new line has none. */
  passageKey: string | null;
  change: PassageChange;
  /** PRIVATE. The variant's words of the passage; none when it leaves the passage out. */
  wording: string;
}

/** The facts of a variant that the page edits. */
export interface VariantFields extends PanelFields {
  /** The key of the words version it belongs to. It moves only while no row ticks it (rule 29). */
  versionKey: string;
  name: string;
  description: string;
  /** The person or band it is first known from (item 100: one or the other). */
  firstKnownFrom: FirstKnown | null;
  /** Who made the change: a claim, with how sure (item 77). */
  origin: Picked | null;
  originCertainty: string;
}

export interface VariantDraft extends VariantFields {
  /** `var-<id>`, or `var-new<n>`. */
  key: string;
  id: number | null;
  rev: number;
  passages: VariantPassageDraft[];
  /** A stored variant the curator deleted: it stays in the list until the draft saves. */
  removed: boolean;
}

/** One row that ticks a variant: "1981-03-14 · Test Band · set 1, row 2", linked to the row in the show editor. */
export interface UsedAtRow {
  segmentId: number;
  line: string;
  href: string;
}

/** A stored variant, as the page reads it: its facts, its passages and the rows that tick it. */
export interface StoredVariant extends PanelFields {
  id: number;
  rev: number;
  versionId: number;
  name: string;
  description: string;
  firstKnownFrom: FirstKnown | null;
  origin: Picked | null;
  originCertainty: string;
  passages: Array<{ id: number; rev: number; passageId: number; change: PassageChange; wording: string }>;
  /** The rows that tick it, by show date. */
  usedAt: UsedAtRow[];
  /** "used at no show", "used at 2 shows" (`usedAtWords`). */
  usedAtWords: string;
}

/** A rendition of one of the work's rows, for the side panel: its row, by show date, and its description. */
export interface RailRendition {
  id: number;
  line: string;
  href: string;
  description: string;
}
