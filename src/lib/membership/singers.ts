/**
 * Who sang a segment (architecture 2.8, data-model items 33, 83 and 121). First found wins:
 * 1. the segment's own lead vocal entries (a harmony or backing entry alone settles nothing);
 * 2. the work's default singers, those who are in the lineup for the segment;
 * 3. Hunter.
 * A segment that is not sung (played, spoken, a recording played) or that has no work has no
 * derived singer: only rule 1 can name one. Pure: no database.
 */
import { inLineup, lineupState, type LineupEntryFact, type LineupPlace } from "./lineup";

export type VocalRoleName = "LEAD" | "HARMONY" | "BACKING";

export interface SingerEntry {
  /** Null when the singer is not known (and is not Hunter). */
  personId: number | null;
  role: VocalRoleName;
}

export interface Singers {
  source: "vocal" | "default" | "hunter" | "none";
  people: SingerEntry[];
}

export interface SingersInput {
  /** The segment's vocal entries. */
  vocals: readonly SingerEntry[];
  /** The work's default singers, who are people (a default singer is never a band). Empty with no work. */
  defaultSingers: readonly number[];
  /** True when the segment has a work and its delivery is sung (the segment's, else the work's). */
  isSung: boolean;
  hunterId: number | null;
  /** The lineup entries that can name any default singer or Hunter at this place. */
  lineup: readonly LineupEntryFact[];
  at: LineupPlace;
}

const NONE: Singers = { source: "none", people: [] };

/** The delivery words that mean a song is sung. No delivery at all means sung. */
export function isSungDelivery(delivery: string | null | undefined): boolean {
  return delivery === null || delivery === undefined || delivery === "SUNG" || delivery === "SUNG_A_CAPPELLA";
}

export function singersOf(input: SingersInput): Singers {
  // Only a lead entry settles who sang. A harmony or backing entry alone does not.
  const leads = input.vocals.filter((vocal) => vocal.role === "LEAD");
  if (leads.length > 0) return { source: "vocal", people: leads };
  if (!input.isSung) return NONE;
  const present = input.defaultSingers.filter((id) => inLineup(id, input.lineup, input.at));
  if (present.length > 0) return { source: "default", people: present.map((personId) => ({ personId, role: "LEAD" })) };
  if (input.hunterId === null || lineupState(input.hunterId, input.lineup, input.at) === "absent") return NONE;
  return { source: "hunter", people: [{ personId: input.hunterId, role: "LEAD" }] };
}
