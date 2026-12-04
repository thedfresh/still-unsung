import type { Choice, DateText, PanelData, PanelDraft, PanelFields, Stored } from "@/lib/records/edit-types";
import type { InstrumentPick } from "@/lib/records/instrument-edits";

/**
 * What the band editor reads and what its form holds, beyond the shared parts in
 * `src/lib/records/edit-types.ts`. Plain values: no database, no React.
 */

export interface BandFields extends PanelFields {
  name: string;
  displayName: string;
  /** Whether the band is one of Hunter's own. */
  isHunterBand: boolean;
}

/** One member of the band: a lineup entry at band level (item 84). */
export interface MemberRow extends Stored {
  personId: number | null;
  personLabel: string;
  /** When the person was in the band, in the shared partial-date shape. */
  date: DateText;
  /** How sure we are the person was a member. */
  certainty: string;
  sings: boolean;
  instruments: InstrumentPick[];
}

export interface BandDraft extends PanelDraft {
  fields: BandFields;
  members: MemberRow[];
}

export interface BandEditData extends PanelData {
  id: number;
  rev: number;
  /** The name, for the page heading. */
  name: string;
  draft: BandDraft;
  instrumentChoices: Choice[];
  /** The address of the list of the band's shows. */
  showsHref: string;
  /** How many shows the band is billed at. */
  showCount: number;
  /** The works written for the band, as titles. Read-only. */
  worksWrittenFor: string[];
}
