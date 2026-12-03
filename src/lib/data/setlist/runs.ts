/**
 * The runs of a set: the stretches of rows joined by "runs into" (item 148). A set is a flat
 * list, so a run is a slice of it: from the start of the set, or the row after one that stops,
 * to the next row that stops. A page may draw a run as one piece. Pure: no database, no React,
 * and it never changes its input.
 */
export function runs<T extends { joinsNext: boolean }>(rows: readonly T[]): T[][] {
  const out: T[][] = [];
  let current: T[] = [];
  for (const row of rows) {
    current.push(row);
    if (!row.joinsNext) {
      out.push(current);
      current = [];
    }
  }
  // A last row that still says "runs into" has nothing after it: it closes its run.
  if (current.length > 0) out.push(current);
  return out;
}
