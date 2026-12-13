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

/**
 * Add a new content row at the end, so it shows and saves last. The database sorts a row with no
 * order after every numbered row, and stored rows can have none (an imported album link with no
 * track, a row added from the work editor). So when a kept row has no order, the kept rows are
 * numbered 1, 2, 3 first, as `moveContent` does. Otherwise the new row comes after every number.
 */
export function addContent(rows: ContentRow[], row: ContentRow): ContentRow[] {
  if (rows.some((r) => !r.removed && r.position.trim() === "")) {
    let next = 0;
    const numbered = rows.map((r) => (r.removed ? r : { ...r, position: String(++next) }));
    return [...numbered, { ...row, position: String(next + 1) }];
  }
  const numbers = rows.map((r) => Number(r.position)).filter((n) => Number.isInteger(n) && n > 0);
  return [...rows, { ...row, position: String(Math.max(0, ...numbers) + 1) }];
}
