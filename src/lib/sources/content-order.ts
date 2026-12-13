import { moveKept } from "@/lib/order/move-item";
import type { ContentRow } from "./edit-types";

/**
 * Move one content row among the rows that are not removed, from one shown index to another (a
 * drag, or Alt+↑/↓ and the ⋯ menu by one step), then number those rows 1, 2, 3 in the new order
 * (HSA-511). The list order is the order the editor shows; no field holds a typed order. A removed
 * row goes to the end and keeps its number. A move that changes nothing gives the list back
 * unchanged. Pure: no database, no React.
 */
export function moveContent(rows: ContentRow[], from: number, to: number): ContentRow[] {
  const moved = moveKept(rows, from, to);
  if (moved === rows) return rows;
  let next = 0;
  return moved.map((row) => (row.removed ? row : { ...row, position: String(++next) }));
}

/** The order of a new content row: after every row in the list, so it shows and saves last. */
export function nextContentPosition(rows: ContentRow[]): string {
  const numbers = rows.map((row) => Number(row.position)).filter((n) => Number.isInteger(n) && n > 0);
  return String(Math.max(rows.filter((row) => !row.removed).length, ...numbers) + 1);
}
