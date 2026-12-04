/**
 * The marks of a work's rows that need the show order (HSA-291): the gap, the debut, the last play
 * and the first heard. The counting rules (`src/lib/data/counting/where.ts`) say which rows are
 * counted plays; these four marks are found here, once, from the rows in the show order. Pure: no
 * database.
 */

/**
 * A comeback (a "bustout"): a play after a gap of at least this many counted shows (HSA-325). The
 * one number; the Show view's Stats section reads it through `showStats`.
 */
export const BUSTOUT_GAP = 50;

/** Is a play with this gap a comeback? A debut has no gap, so it is never one. */
export function isBustout(gap: number | null): boolean {
  return gap !== null && gap >= BUSTOUT_GAP;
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
    return { ...row, gap, debut, lastPlay: row.countedPlay && at === lastAt, firstHeard: at === firstHeardAt };
  });
}
