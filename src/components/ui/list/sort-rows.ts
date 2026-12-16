import type { DataRow } from "@/components/ui/data-table";
import { placeLineText } from "@/lib/data/wording";
import { sortValues, type SortValue } from "@/lib/lists/instant";
import { compareNames } from "@/lib/order/names";
import type { SortRow } from "./sort-table";

/** What each column of a table sorts by, from a row and its place in the table's own order. */
export type SortColumns<T> = Record<string, (row: T, index: number) => SortValue>;

/**
 * The rows of a `SortTable` (HSA-557), drawn on the server: each row's cells (`row`) and what each
 * column sorts by (`columns`). A text sorts in the name order (`compareNames`), so the browser
 * only compares numbers. The rows come in the table's own order.
 */
export function sortTableRows<T>(rows: readonly T[], columns: SortColumns<T>, row: (item: T) => DataRow): SortRow[] {
  const values = sortValues(rows, columns, compareNames);
  return rows.map((item, i) => ({ ...row(item), values: values[i] }));
}

/**
 * The Date, Band and Venue columns of a table of shows: the date by the show order (the rows come
 * in it), the band by its name, the venue by its place line ("Venue, Town, ST").
 */
export function showColumns<T>(band: (row: T) => string | null, placeLine: (row: T) => readonly { name: string }[]): SortColumns<T> {
  return {
    date: (_row, i) => i,
    band,
    venue: (row) => placeLineText(placeLine(row)),
  };
}
