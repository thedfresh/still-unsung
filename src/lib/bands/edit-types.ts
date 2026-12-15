import type { Choice, CitationRow, DateText, FrameData, PanelData, PanelDraft, PanelFields, SlugFields, Stored } from "@/lib/records/edit-types";
import type { InstrumentPick } from "@/lib/records/instrument-edits";
import type { BandShowFact } from "@/lib/membership/band-checks";
import type { Strip } from "./timeline";
import type { RoleCard } from "@/lib/people/edit-types";

/**
 * What the band editor reads and what its form holds, beyond the shared parts in
 * `src/lib/records/edit-types.ts`. Plain values: no database, no React.
 */

export interface BandFields extends PanelFields, SlugFields {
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
  /** The membership's own citations: a member is its own record. A new member has none until it is saved. */
  citations: CitationRow[];
}

export interface BandDraft extends PanelDraft {
  fields: BandFields;
  members: MemberRow[];
}

export interface BandEditData extends PanelData, FrameData {
  id: number;
  rev: number;
  /** The name, for the page heading. */
  name: string;
  /** The band's theme class (`bandThemeClass`): the colour of its list card's header (HSA-527). */
  theme: string;
  draft: BandDraft;
  instrumentChoices: Choice[];
  /** The address of the list of the band's shows. */
  showsHref: string;
  /** How many shows the band is billed at. */
  showCount: number;
  /** The works written for the band, as titles. Read-only. */
  worksWrittenFor: string[];
  /** The instruments each person has by default, by person ID. Shown in grey on a member with none of its own. */
  personInstruments: Record<number, number[]>;
  /** Robert Hunter's person ID: he is a member of every show of his own bands. */
  hunterId: number | null;
  /** Every show of the band, private ones too, with its date: what the review counts on. */
  shows: BandShowFact[];
  /** The strip of who was in the band over time, from the saved members; null when no member has a date. */
  strip: Strip | null;
  /** The shows of the band that no saved member's dates reach: how many, and the first few. */
  outside: { count: number; shows: Array<{ id: number; label: string; href: string }> };
  /** The saved members with no dates, by the person's name. */
  undated: string[];
  /** The band's shows first, then where else it appears, with the kind line and the role line (HSA-536). */
  roles: RoleCard;
  /** The band's shows, a count for each year (null: no year known), in year order. */
  showsByYear: Array<{ year: number | null; count: number }>;
}
