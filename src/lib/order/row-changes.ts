import { same } from "@/lib/same-value";

/** How a row of a list differs from the saved list (HSA-528): it is new, it moved, or a field changed. */
export type RowChange = "new" | "moved" | "changed";

/** The fields a row's comparison leaves out: a stored position is the order, and the order is "moved". */
const ORDER_FIELDS = new Set(["position", "sortKey"]);

const withoutOrder = (row: object) => Object.fromEntries(Object.entries(row).filter(([field]) => !ORDER_FIELDS.has(field)));

const kept = <T extends { key: string; removed?: boolean }>(rows: readonly T[]) => rows.filter((row) => row.removed !== true);

/**
 * The rows of a draft's list that differ from the saved list, by key (HSA-528). A removed row is
 * not in either list. A row with no saved twin is new. A row whose fields differ, its position
 * left out, is changed. A row whose place among the rows in both lists differs is moved, so a
 * swap marks both rows. Changed wins over moved. Pure.
 */
export function rowChanges<T extends { key: string; removed?: boolean }>(saved: readonly T[], draft: readonly T[]): Map<string, RowChange> {
  const before = kept(saved);
  const now = kept(draft);
  const savedByKey = new Map(before.map((row) => [row.key, row]));
  const nowKeys = new Set(now.map((row) => row.key));
  const savedOrder = before.filter((row) => nowKeys.has(row.key)).map((row) => row.key);
  const draftOrder = now.filter((row) => savedByKey.has(row.key)).map((row) => row.key);
  const out = new Map<string, RowChange>();
  for (const row of now) {
    const old = savedByKey.get(row.key);
    if (!old) out.set(row.key, "new");
    else if (!same(withoutOrder(old), withoutOrder(row))) out.set(row.key, "changed");
    else if (savedOrder.indexOf(row.key) !== draftOrder.indexOf(row.key)) out.set(row.key, "moved");
  }
  return out;
}

/**
 * The same for a list of plain values with no key (a text list): a row is keyed by its index. A
 * row past the saved list's end is new; a row with another value is changed.
 */
export function valueChanges<V>(saved: readonly V[], draft: readonly V[], keyOf: (index: number) => string): Map<string, RowChange> {
  const out = new Map<string, RowChange>();
  draft.forEach((value, index) => {
    if (index >= saved.length) out.set(keyOf(index), "new");
    else if (!same(saved[index], value)) out.set(keyOf(index), "changed");
  });
  return out;
}
