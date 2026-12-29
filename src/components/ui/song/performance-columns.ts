import type { PublicPerformance } from "@/lib/data/public/work-types";
import { entrySize } from "@/lib/records/entry-size";

// The columns of the song page's performance table that hold a value (HSA-664). A plain module,
// not a client one: the page (on the server) and the table (an island) both read it, and a value
// that a client module exports reaches a server module of Next.js only as a client reference.

/** The columns of the table, in order. "date" always shows. */
export const PERFORMANCE_KEYS = ["date", "venue", "band", "set", "before", "after", "gap"] as const;

export type PerformanceKey = (typeof PERFORMANCE_KEYS)[number];

/**
 * The set of a row as the table shows it. A studio session says so once in its row: after the
 * band. So a set named as the show type ("Studio Session") is left out.
 */
export function setOf(row: Pick<PublicPerformance, "set" | "showKind">): string | null {
  if (!row.set) return null;
  return row.showKind && row.set.trim().toLowerCase() === row.showKind.trim().toLowerCase() ? null : row.set;
}

/** True when the row has a value in the column. */
function holds(row: PublicPerformance, key: PerformanceKey): boolean {
  switch (key) {
    case "date":
      return true;
    case "venue":
      return row.show.placeLine.length > 0;
    case "band":
      return row.band !== null || row.showKind !== null;
    case "set":
      return setOf(row) !== null;
    case "before":
      return row.before !== null;
    case "after":
      return row.after !== null;
    case "gap":
      return row.gap !== null;
  }
}

/** The columns the table shows: a column with no value in any row is left out, and so is the gap of a song with two to five rows (the size rule `few`). */
export function shownPerformanceKeys(rows: readonly PublicPerformance[]): PerformanceKey[] {
  return PERFORMANCE_KEYS.filter((key) => !(key === "gap" && entrySize(rows.length) === "few") && rows.some((row) => holds(row, key)));
}
