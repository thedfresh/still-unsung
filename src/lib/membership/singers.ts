/**
 * Who sang a segment (architecture 2.8, data-model items 33, 83 and 121). First found wins:
 * 1. the segment's own lead vocal entries of the whole row (a harmony or backing entry alone
 *    settles nothing, and nor does a lead of one part: a passage, or a description such as
 *    "last chorus"; user, 2026-12-05);
 * 2. the work's default singers, those who are in the lineup for the segment;
 * 3. Hunter.
 * A segment that is not sung (played, spoken, a recording played) or that has no work has no
 * derived singer: only rule 1 can name one. A lead of one part is an extra (`partSingers`): it
 * never changes who is counted as singing the song. Pure: no database.
 */
import { inLineup, lineupState, type LineupEntryFact, type LineupPlace } from "./lineup";

export type VocalRoleName = "LEAD" | "HARMONY" | "BACKING";

export interface SingerEntry {
  /** Null when the singer is not known (and is not Hunter). */
  personId: number | null;
  role: VocalRoleName;
  /** The scope: a passage of the work, else a short description. Both null: the whole row. */
  passageId: number | null;
  scopeNote: string | null;
}

/** A singer the rule names for the whole song. */
export interface Singer {
  personId: number | null;
  role: VocalRoleName;
}

export interface Singers {
  source: "vocal" | "default" | "hunter" | "none";
  people: Singer[];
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

/** True when the entry covers the whole row: no passage and no description (a blank one is none). */
export function isWholeRow(vocal: Pick<SingerEntry, "passageId" | "scopeNote">): boolean {
  return vocal.passageId === null && !vocal.scopeNote?.trim();
}

/** True when the entry is a lead of the whole row: the one kind of entry that settles who sang. */
export function isSongLead(vocal: Pick<SingerEntry, "passageId" | "scopeNote"> & { role: string }): boolean {
  return vocal.role === "LEAD" && isWholeRow(vocal);
}

/**
 * The vocal entries that sang beside the song's singer: harmony, backing, and a lead of one part
 * ("lead on the bridge"). The singers that `singersOf` names from the entries are never among them.
 */
export function partSingers<T extends SingerEntry>(vocals: readonly T[]): T[] {
  return vocals.filter((vocal) => !isSongLead(vocal));
}

export function singersOf(input: SingersInput): Singers {
  // Only a lead of the whole row settles who sang. A harmony, backing or part-only lead does not.
  const leads = input.vocals.filter(isSongLead);
  if (leads.length > 0) return { source: "vocal", people: leads.map(({ personId, role }) => ({ personId, role })) };
  if (!input.isSung) return NONE;
  const present = input.defaultSingers.filter((id) => inLineup(id, input.lineup, input.at));
  if (present.length > 0) return { source: "default", people: present.map((personId) => ({ personId, role: "LEAD" })) };
  if (input.hunterId === null || lineupState(input.hunterId, input.lineup, input.at) === "absent") return NONE;
  return { source: "hunter", people: [{ personId: input.hunterId, role: "LEAD" }] };
}
