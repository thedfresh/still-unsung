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
  /**
   * The heading sorts by the column: a link to the sorted view (`href`), or a button that sorts in
   * the page (`onSort`, an instant list). `sorted` is the column's state now.
   */
  sort?: ({ href: string; onSort?: never } | { onSort: () => void; href?: never }) & { sorted: "ascending" | "descending" | null };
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
  /** Hide the row: an instant list's search or tab leaves it out, but it stays in the markup. */
  hidden?: boolean;
}

/** The cell styles of a "scroll" table, once on the table instead of on every cell. */
const SCROLL_CELLS =
  "[&_td]:px-3 [&_td]:py-1.5 [&_td]:align-top [&_td]:text-body [&_tr[data-muted]_td]:text-muted [&_tbody_tr]:border-b [&_tbody_tr]:border-line [&_tbody_tr:last-child]:border-b-0";

/** A row of a "scroll" table: native table markup with no extra attributes, so a long list stays small. */
function LeanRow({ row, columns }: { row: DataRow; columns: readonly DataColumn[] }) {
  return (
    <tr id={row.id} hidden={row.hidden} data-muted={row.muted || undefined}>
      {columns.map((column) => {
        const className = [column.align === "end" ? "text-right" : "", column.className ?? ""].join(" ").trim();
        return (
          <td key={column.key} className={className || undefined}>
            {row.cells[column.key]}
          </td>
        );
      })}
    </tr>
  );
}

function SortMark({ sorted }: { sorted: "ascending" | "descending" | null }) {
  return <span aria-hidden="true">{sorted === "ascending" ? "▲" : sorted === "descending" ? "▼" : ""}</span>;
}

/**
 * A dense table (round 3), such as a song's performances: small type, one line a row, a quiet
 * header. Under 640 px each row becomes one block and each cell starts with its column's label,
 * so nothing scrolls sideways; an empty cell is hidden there. A row's `detail` is one full-width
 * cell under it, such as a reading view. The header row stays in the markup for screen readers. Explicit roles keep the table
 * semantics when `display:block` would drop them (Safari), and the label text is silent.
 */
export function DataTable({
  caption,
  columns,
  rows,
  layout = "stack",
}: {
  caption: ReactNode;
  columns: readonly DataColumn[];
  rows: readonly DataRow[];
  /**
   * "stack": under 640 px each row is a block (the default). "scroll": the table keeps its columns
   * and headings at every width and scrolls sideways in its box (an instant list, HSA-443). The box
   * takes focus, so a keyboard can scroll it. It is `relative`, so an `sr-only` text in a cell
   * stays inside it and never widens the page. Its rows are lean, for a long list: the cell styles
   * sit once on the table, and a row has no band and no detail. A muted row (a song only heard,
   * HSA-581) marks itself, and the table's styles turn its cells grey.
   */
  layout?: "stack" | "scroll";
}) {
  const stack = layout === "stack";
  const sm = (classes: string) => (stack ? classes : "");
  const table = (
    <table role="table" className={`w-full border-collapse text-small ${stack ? "max-sm:block" : SCROLL_CELLS}`}>
      <caption className="sr-only">{caption}</caption>
      <thead role="rowgroup" className={`bg-surface ${sm("max-sm:sr-only")}`}>
        <tr role="row">
          {columns.map((column) => (
            <th
              key={column.key}
              role="columnheader"
              scope="col"
              aria-sort={column.sort ? (column.sort.sorted ?? "none") : undefined}
              className={`border-b border-line px-3 py-2 text-label font-semibold uppercase tracking-wider text-muted ${column.align === "end" ? "text-right" : "text-left"}`}
            >
              {column.sort?.onSort ? (
                <button type="button" onClick={column.sort.onSort} className="inline-flex min-h-6 items-center gap-1 uppercase tracking-wider underline-offset-3 hover:underline">
                  {column.label}
                  <SortMark sorted={column.sort.sorted} />
                </button>
              ) : column.sort ? (
                <Link href={column.sort.href} className="inline-flex min-h-6 items-center gap-1 uppercase underline-offset-3 hover:underline">
                  {column.label}
                  <SortMark sorted={column.sort.sorted} />
                </Link>
              ) : (
                column.label
              )}
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup" className={sm("max-sm:block")}>
        {!stack && rows.map((row) => <LeanRow key={row.key} row={row} columns={columns} />)}
        {stack && rows.map((row) => (
          <Fragment key={row.key}>
            <tr
              id={row.id}
              role="row"
              hidden={row.hidden}
              data-muted={row.muted || undefined}
              className={`${row.band === undefined ? "" : bandStripeClass(row.band)} ${row.detail ? "" : "border-b border-line last:border-b-0"} ${sm("max-sm:block max-sm:px-3.5 max-sm:py-2.5")}`}
            >
              {columns.map((column) => (
                <td
                  key={column.key}
                  role="cell"
                  data-label={column.label}
                  className={`px-3 py-1.5 align-top ${row.muted ? "text-muted" : "text-body"} ${sm("max-sm:block max-sm:p-0 max-sm:empty:hidden max-sm:before:mr-1 max-sm:before:text-muted max-sm:before:content-[attr(data-label)_':_'_/_'']")} ${column.align === "end" ? (stack ? "sm:text-right" : "text-right") : ""} ${column.className ?? ""}`}
                >
                  {row.cells[column.key]}
                </td>
              ))}
            </tr>
            {row.detail && (
              <tr role="row" hidden={row.hidden} className={`${row.band === undefined ? "" : bandStripeClass(row.band)} border-b border-line last:border-b-0 ${sm("max-sm:block max-sm:px-3.5 max-sm:pb-2.5")}`}>
                <td role="cell" colSpan={columns.length} className={`px-3 pb-3 align-top ${row.muted ? "text-muted" : "text-body"} ${sm("max-sm:block max-sm:p-0")}`}>
                  {row.detail}
                </td>
              </tr>
            )}
          </Fragment>
        ))}
      </tbody>
    </table>
  );
  if (stack) return <div className="overflow-hidden rounded-card border border-line bg-paper shadow-card">{table}</div>;
  return (
    <div tabIndex={0} role="region" aria-label={typeof caption === "string" ? caption : undefined} className="relative overflow-x-auto rounded-card border border-line bg-paper shadow-card">
      {table}
    </div>
  );
}
