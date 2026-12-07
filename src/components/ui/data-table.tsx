import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { bandStripeClass, type ThemedBand } from "@/lib/band-theme";

/** A column of a `DataTable`: its key in each row, its heading, and how its cells line up. */
export interface DataColumn {
  key: string;
  label: string;
  /** Numbers line up on the right from 640 px up. */
  align?: "start" | "end";
  /** Extra classes for the column's cells, such as a width or `whitespace-nowrap`. */
  className?: string;
  /** The heading as a link that sorts by the column; `sorted` is the column's state now. */
  sort?: { href: string; sorted: "ascending" | "descending" | null };
}

/** A row of a `DataTable`: a stable key and one cell for each column key. */
export interface DataRow {
  key: string;
  cells: Record<string, ReactNode>;
  /** The row's element id, such as an anchor a link points at. */
  id?: string;
  /** A full-width line under the row's cells, such as a reading view; it belongs to the row. */
  detail?: ReactNode;
  /** Draw the row in the muted grey, such as a song Hunter sat out (item 153). */
  muted?: boolean;
  /**
   * The show's own band, as a left stroke in the band's colour (`bandStripeClass`). Leave it out
   * for a table with no band. Pass null for a show with no public band: it takes the Ad Hoc colour.
   */
  band?: ThemedBand | null;
}

/**
 * A dense table (round 3), such as a song's performances: small type, one line a row, a quiet
 * header. Under 640 px each row becomes one block and each cell starts with its column's label,
 * so nothing scrolls sideways; an empty cell is hidden there. A row's `detail` is one full-width
 * cell under it, such as a reading view. The header row stays in the markup for screen readers. Explicit roles keep the table
 * semantics when `display:block` would drop them (Safari), and the label text is silent.
 */
export function DataTable({ caption, columns, rows }: { caption: ReactNode; columns: readonly DataColumn[]; rows: readonly DataRow[] }) {
  return (
    <div className="overflow-hidden rounded-card border border-line bg-paper shadow-card">
      <table role="table" className="w-full border-collapse text-small max-sm:block">
        <caption className="sr-only">{caption}</caption>
        <thead role="rowgroup" className="bg-surface max-sm:sr-only">
          <tr role="row">
            {columns.map((column) => (
              <th
                key={column.key}
                role="columnheader"
                scope="col"
                aria-sort={column.sort ? (column.sort.sorted ?? "none") : undefined}
                className={`border-b border-line px-3 py-2 text-label font-semibold uppercase tracking-wider text-muted ${column.align === "end" ? "text-right" : "text-left"}`}
              >
                {column.sort ? (
                  <Link href={column.sort.href} className="inline-flex min-h-6 items-center gap-1 uppercase underline-offset-3 hover:underline">
                    {column.label}
                    <span aria-hidden="true">{column.sort.sorted === "ascending" ? "▲" : column.sort.sorted === "descending" ? "▼" : ""}</span>
                  </Link>
                ) : (
                  column.label
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup" className="max-sm:block">
          {rows.map((row) => (
            <Fragment key={row.key}>
              <tr
                id={row.id}
                role="row"
                data-muted={row.muted || undefined}
                className={`${row.band === undefined ? "" : bandStripeClass(row.band)} ${row.detail ? "" : "border-b border-line last:border-b-0"} max-sm:block max-sm:px-3.5 max-sm:py-2.5`}
              >
                {columns.map((column) => (
                  <td
                    key={column.key}
                    role="cell"
                    data-label={column.label}
                    className={`px-3 py-1.5 align-top ${row.muted ? "text-muted" : "text-body"} max-sm:block max-sm:p-0 max-sm:empty:hidden max-sm:before:mr-1 max-sm:before:text-muted max-sm:before:content-[attr(data-label)_':_'_/_''] ${column.align === "end" ? "sm:text-right" : ""} ${column.className ?? ""}`}
                  >
                    {row.cells[column.key]}
                  </td>
                ))}
              </tr>
              {row.detail && (
                <tr role="row" className={`${row.band === undefined ? "" : bandStripeClass(row.band)} border-b border-line last:border-b-0 max-sm:block max-sm:px-3.5 max-sm:pb-2.5`}>
                  <td role="cell" colSpan={columns.length} className={`px-3 pb-3 align-top ${row.muted ? "text-muted" : "text-body"} max-sm:block max-sm:p-0`}>
                    {row.detail}
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
