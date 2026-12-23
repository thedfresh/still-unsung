/**
 * Bill lines (HSA-307): how an act on a bill relates to Hunter's own
 * act at the same show. Pure: no database, no React. "Shared a bill" means the show has an entry for
 * Hunter's act and one for the act. "Hunter opened for them" means Hunter's entry is an opener and
 * the act's entry is a headliner.
 */
import { publicCertaintyNote } from "@/lib/data/wording/dates";

/** The roles of an act on a bill (the schema's `BillRole`). */
export type BillRole = "HEADLINER" | "OPENER" | "CO_BILL" | "SET_BREAK";

/** One bill entry as the rule reads it: the role, the act and whether the act is Hunter's own. */
export interface BillAct {
  role: BillRole;
  bandId: number | null;
  personId: number | null;
  /** True for one of Hunter's own bands, or for Hunter himself. */
  isHunter: boolean;
}

/** The bill of one counted show. */
export interface BillShow {
  showId: number;
  acts: BillAct[];
}

export type ActRef = { bandId: number } | { personId: number };

export interface BillLines {
  /** Counted shows where the act and Hunter's act were on one bill. */
  shared: number;
  /** Of those, the shows where Hunter opened for the act. */
  openedFor: number;
  /** The shows of each kind, in the order given. */
  sharedShowIds: number[];
  openedForShowIds: number[];
}

const NONE: BillLines = { shared: 0, openedFor: 0, sharedShowIds: [], openedForShowIds: [] };

function isAct(entry: BillAct, act: ActRef): boolean {
  return "bandId" in act ? entry.bandId === act.bandId : entry.personId === act.personId;
}

/** The bill lines of one act over the bills given. An act that is Hunter's own has none. */
export function billLinesOf(shows: BillShow[], act: ActRef): BillLines {
  const sharedShowIds: number[] = [];
  const openedForShowIds: number[] = [];
  for (const show of shows) {
    const mine = show.acts.filter((entry) => isAct(entry, act));
    if (mine.length === 0 || mine.some((entry) => entry.isHunter)) continue;
    const hunter = show.acts.filter((entry) => entry.isHunter);
    if (hunter.length === 0) continue;
    sharedShowIds.push(show.showId);
    if (hunter.some((h) => h.role === "OPENER") && mine.some((entry) => entry.role === "HEADLINER")) openedForShowIds.push(show.showId);
  }
  if (sharedShowIds.length === 0) return NONE;
  return { shared: sharedShowIds.length, openedFor: openedForShowIds.length, sharedShowIds, openedForShowIds };
}

/** The acts that shared a bill with Hunter, bands and people, each with its number of shared shows. */
export function actsOnBills(shows: BillShow[]): { act: ActRef; shared: number }[] {
  const acts = new Map<string, ActRef>();
  for (const entry of shows.flatMap((show) => show.acts)) {
    if (entry.isHunter) continue;
    if (entry.bandId !== null) acts.set(`band ${entry.bandId}`, { bandId: entry.bandId });
    else if (entry.personId !== null) acts.set(`person ${entry.personId}`, { personId: entry.personId });
  }
  return [...acts.values()].map((act) => ({ act, shared: billLinesOf(shows, act).shared })).filter((row) => row.shared > 0);
}

/** One act on a show's own bill, by its public name. */
export interface NamedBillAct {
  role: BillRole;
  /** True for one of Hunter's own bands, or for Hunter himself. */
  isHunter: boolean;
  /** The act's band, when it is a band. */
  bandId?: number | null;
  /** The act's public name; null when the act is private. */
  name: string | null;
  /** How sure the entry is; a value that is not confirmed shows after the name. */
  certainty?: string | null;
}

/** The other acts on one show's bill: the acts Hunter opened for, and the rest, each in bill order. */
export interface ShowBill {
  openedFor: string[];
  with: string[];
}

/**
 * The bill line of one of Hunter's shows (the year list's card, HSA-385). The show is Hunter's
 * own, so every public act that is not his shares the bill. Hunter opened for an act when his
 * entry is an opener and the act's entry is a headliner, as in `billLinesOf`. Null when the bill
 * holds no other public act. The show's own band (`ownBandId`) is not an act to name, as a guest
 * appearance's card is that band's. A name that is not confirmed carries its certainty note.
 */
export function showBillOf(acts: readonly NamedBillAct[], ownBandId: number | null = null): ShowBill | null {
  return billOfActs(acts, ownBandId);
}

/** One entry of a show's bill as the show editor reads it: the act by band or person, its name and how sure. */
export interface EditedBillAct {
  role: string;
  actBandId: number | null;
  actPersonId: number | null;
  actName: string;
  certainty: string;
}

/**
 * The bill of one show in the show editor (HSA-533): the acts Hunter opened for, and the rest. The
 * show's own band is Hunter's act, as is Hunter named as a person. Every act is named: the admin
 * sees private records too.
 */
export function editedShowBill(entries: readonly EditedBillAct[], own: { bandId: number | null; hunterId: number | null }): ShowBill | null {
  return billOfActs(
    entries.map((entry) => ({
      role: entry.role as BillRole,
      isHunter: (entry.actBandId !== null && entry.actBandId === own.bandId) || (entry.actPersonId !== null && entry.actPersonId === own.hunterId),
      bandId: entry.actBandId,
      name: entry.actName,
      certainty: entry.certainty,
    })),
    null,
  );
}

function billOfActs(acts: readonly NamedBillAct[], ownBandId: number | null): ShowBill | null {
  const hunterOpened = acts.some((act) => act.isHunter && act.role === "OPENER");
  const out: ShowBill = { openedFor: [], with: [] };
  for (const act of acts) {
    if (act.isHunter || act.name === null) continue;
    if (ownBandId !== null && act.bandId === ownBandId) continue;
    const named = `${act.name}${publicCertaintyNote(act.certainty)}`;
    if (hunterOpened && act.role === "HEADLINER") out.openedFor.push(named);
    else out.with.push(named);
  }
  return out.openedFor.length + out.with.length === 0 ? null : out;
}
