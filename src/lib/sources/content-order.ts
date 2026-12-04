import type { ContentRow } from "./edit-types";

/**
 * Move one content row up or down among the rows that are not removed, then number those rows
 * 1, 2, 3 in the new order. The list order is the order the editor shows. A removed row keeps its
 * place and its number. A row that cannot move (the first one up, the last one down) gives the
 * list back unchanged. Pure: no database, no React.
 */
export function moveContent(rows: ContentRow[], key: string, direction: "up" | "down"): ContentRow[] {
  const shown = rows.filter((row) => !row.removed);
  const from = shown.findIndex((row) => row.key === key);
  const to = direction === "up" ? from - 1 : from + 1;
  if (from < 0 || to < 0 || to >= shown.length) return rows;
  const order = [...shown];
  [order[from], order[to]] = [order[to], order[from]];
  const numbered = new Map(order.map((row, index) => [row.key, { ...row, position: String(index + 1) }]));
  let next = 0;
  return rows.map((row) => (row.removed ? row : numbered.get(order[next++].key)!));
}
