import type { PublicSegment } from "@/lib/data/public/show-types";
import { runs } from "./runs";

/** An improvised piece found in a set: its rows are a slice of the set, in order. */
export interface ImprovisedPiece {
  workId: number;
  /** The index in the set of the piece's first row. */
  start: number;
  /** The rows from the piece's first stretch to its last stretch, the woven songs between them included. */
  rows: PublicSegment[];
}

/**
 * The improvised pieces of one set, read from its flat rows (item 148; architecture 2.10
 * `readingView`). A piece is a work with at least two stretches inside one run, a segment of
 * another work between them, and at least one stretch spoken (a recited stretch, not a song
 * that comes back). A piece ends at its last stretch; a song after it is an ordinary row.
 * At Lupo's, Independence Day alternates with Sugaree in one run. Pure.
 */
export function improvisedPieces(rows: readonly PublicSegment[]): ImprovisedPiece[] {
  const out: ImprovisedPiece[] = [];
  let offset = 0;
  for (const run of runs(rows)) {
    const works = new Set(run.flatMap((row) => (row.workId === null ? [] : [row.workId])));
    for (const workId of works) {
      const own = run.flatMap((row, index) => (row.workId === workId ? [index] : []));
      const first = own[0];
      const last = own[own.length - 1];
      const woven = run.slice(first, last + 1).some((row) => row.workId !== workId);
      const spoken = own.some((index) => run[index].delivery === "SPOKEN");
      // A row belongs to one piece only: the first piece found in a run wins.
      const taken = out.some((piece) => piece.start >= offset && piece.start < offset + run.length);
      if (own.length >= 2 && woven && spoken && !taken) out.push({ workId, start: offset + first, rows: run.slice(first, last + 1) });
    }
    offset += run.length;
  }
  return out;
}
