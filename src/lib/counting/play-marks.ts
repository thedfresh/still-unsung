/**
 * The marks of a work's rows that need the show order (HSA-291): the gap, the debut, the last play
 * and the first heard. The counting rules (`src/lib/data/counting/where.ts`) say which rows are
 * counted plays; these four marks are found here, once, from the rows in the show order. Pure: no
 * database.
 *
 * The mark of a play (HSA-378; the user, 2026-12-05) comes from its debut and last play (`playMark`):
 *
 * - **Only**: the work's one counted play, both the debut and the last play. A song played once is
 *   "only", never "first" or "final".
 * - **First**: the debut of a work played more than once.
 * - **Final**: the last play of a work played more than once.
 * - Any other play has no mark.
 *
 * A comeback (`isBustout`) is a separate flag. A final play can also be a comeback; an only play
 * never is, because a debut has no gap. A fragment is never a play, so it never moves the marks.
 */

/**
 * A comeback (a "bustout"): a play after a gap of at least this many counted shows. The user's
 * threshold (2026-12-16; HSA-568): "first in 112 shows" shows from 100. The one number; the
 * Complete view's Firsts and lasts read it through `showStats`.
 */
export const BUSTOUT_GAP = 100;

/**
 * A rare song: one played at this many counted shows or fewer. Each of its plays gets its number
 * ("2nd known performance"), not only the first and the last (the user, 2026-12-16; HSA-568).
 */
export const RARE_PLAYS = 3;

/** Is a play with this gap a comeback? A debut has no gap, so it is never one. */
export function isBustout(gap: number | null): boolean {
  return gap !== null && gap >= BUSTOUT_GAP;
}

/**
 * A count the Complete view shows for one play (HSA-568): the only, first or last known play; the
 * number of a play of a rare song (`RARE_PLAYS`); a return after `BUSTOUT_GAP` shows or more.
 */
export type PlayCount = { kind: "only" } | { kind: "first" } | { kind: "last" } | { kind: "number"; number: number } | { kind: "return"; gap: number };

/**
 * The counts of one play, past the user's thresholds; none for an ordinary play. `number` is the
 * play's place among the song's counted plays, from 1; `plays` is how many there are. The code
 * counts here; it never classifies a song (the 2026-11-18 rule).
 */
export function playCounts(play: { number: number; plays: number; gap: number | null }): PlayCount[] {
  const out: PlayCount[] = [];
  if (play.plays === 1) out.push({ kind: "only" });
  else if (play.number === 1) out.push({ kind: "first" });
  else if (play.number === play.plays) out.push({ kind: "last" });
  else if (play.plays <= RARE_PLAYS) out.push({ kind: "number", number: play.number });
  if (isBustout(play.gap)) out.push({ kind: "return", gap: play.gap! });
  return out;
}

/** The mark of a counted play: its place among the work's plays. Null for a play between the first and the last. */
export type PlayMark = "only" | "first" | "final" | null;

/** The mark of a row from its debut and last play: the one place the rule lives. */
export function playMark(row: { debut: boolean; lastPlay: boolean }): PlayMark {
  if (row.debut && row.lastPlay) return "only";
  if (row.debut) return "first";
  if (row.lastPlay) return "final";
  return null;
}

/** The longest gap of a work: its size in counted shows, the show of the play before it and the show of the play that ends it. */
export interface LongestGap {
  gap: number;
  /** The show of the play the gap starts after. */
  fromShowId: number;
  /** The show of the play that ends the gap. */
  showId: number;
}

/**
 * The longest gap among a work's marked rows (`markPlays`): only a counted play has a gap. The
 * earliest wins a tie. Null when no play has a gap (never played, or played once).
 */
export function longestGap(rows: readonly { showId: number; gap: number | null; countedPlay?: boolean }[]): LongestGap | null {
  let best: LongestGap | null = null;
  let previous: number | null = null;
  for (const row of rows) {
    // A row that is not a counted play has no gap and does not start one.
    if (row.countedPlay === false) continue;
    if (row.gap !== null && previous !== null && (best === null || row.gap > best.gap)) best = { gap: row.gap, fromShowId: previous, showId: row.showId };
    previous = row.showId;
  }
  return best;
}

/** One row per work per show: is it a counted play, and was the work heard or played there. */
export interface PlayRow {
  showId: number;
  /** A counted play: a counted public segment at a counted show. */
  countedPlay: boolean;
  /** A counted play, or a fragment, tease or quote, at a counted show. */
  countedHeard: boolean;
}

export type Marked<T extends PlayRow> = T & {
  /** The shows in gaps since the previous counted play. Null for the debut and for a row that is not a counted play. */
  gap: number | null;
  debut: boolean;
  lastPlay: boolean;
  /** Only, first or final (`playMark`); null for a row that is not a counted play. */
  mark: PlayMark;
  /** The first counted hearing: a fragment years before the debut is one. */
  firstHeard: boolean;
};

/**
 * Mark the rows of one work. `rows` are in the show order. `gapPlace` gives the place of a show
 * among the counted shows that have a counted play (the "play index"): the gap is the difference of
 * two places, less one. A fragment never has a gap and never moves the next one.
 */
export function markPlays<T extends PlayRow>(rows: readonly T[], gapPlace: ReadonlyMap<number, number>): Marked<T>[] {
  const lastAt = rows.findLastIndex((row) => row.countedPlay);
  const firstHeardAt = rows.findIndex((row) => row.countedHeard);
  let previous: number | null = null;
  let seenPlay = false;
  return rows.map((row, at) => {
    let gap: number | null = null;
    let debut = false;
    if (row.countedPlay) {
      const place = gapPlace.get(row.showId);
      if (previous !== null && place !== undefined) gap = place - previous - 1;
      debut = !seenPlay;
      seenPlay = true;
      previous = place ?? previous;
    }
    const lastPlay = row.countedPlay && at === lastAt;
    return { ...row, gap, debut, lastPlay, mark: playMark({ debut, lastPlay }), firstHeard: at === firstHeardAt };
  });
}
