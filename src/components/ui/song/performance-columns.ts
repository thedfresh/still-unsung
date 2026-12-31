import type { PublicPerformance } from "@/lib/data/public/work-types";

// The set of a performance as the song page names it (HSA-664). A plain module: the page reads it on the server.

/**
 * The set of a row as the page shows it. A studio session says so once in its row: after the
 * band. So a set named as the show type ("Studio Session") is left out.
 */
export function setOf(row: Pick<PublicPerformance, "set" | "showKind">): string | null {
  if (!row.set) return null;
  return row.showKind && row.set.trim().toLowerCase() === row.showKind.trim().toLowerCase() ? null : row.set;
}
