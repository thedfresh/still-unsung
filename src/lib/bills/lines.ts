/**
 * Bill lines (HSA-307, architecture P12 and P14, Q15): how an act on a bill relates to Hunter's own
 * act at the same show. Pure: no database, no React. "Shared a bill" means the show has an entry for
 * Hunter's act and one for the act. "Hunter opened for them" means Hunter's entry is an opener and
 * the act's entry is a headliner.
 */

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

/** The bill lines of every band that shared a bill with Hunter, by band ID. */
export function billLinesByBand(shows: BillShow[]): Map<number, BillLines> {
  const ids = new Set(shows.flatMap((show) => show.acts.flatMap((entry) => (entry.bandId === null || entry.isHunter ? [] : [entry.bandId]))));
  const out = new Map<number, BillLines>();
  for (const bandId of ids) {
    const lines = billLinesOf(shows, { bandId });
    if (lines.shared > 0) out.set(bandId, lines);
  }
  return out;
}
