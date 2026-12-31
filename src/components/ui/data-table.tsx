import Link from "next/link";
import type { ReactNode } from "react";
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
   * The phone layout of a "scroll" table (under 640 px). A table where a column has this puts each
   * row on two lines with no labels: "name" at the left of the first line, "count" at its right.
   * A "hidden" column is left out; the row's `phoneLine` is the second line. The headings stay, as
   * the sort controls, in one wrapped line. In a "stack" table the same words drop the labels: "line"
   * takes a whole line under the first (HSA-664).
   */
  phone?: "name" | "count" | "line" | "hidden";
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
  /** The second line of a phone layout (`DataColumn.phone`): shown under 640 px only. */
  phoneLine?: ReactNode;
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

/**
 * The cell styles of a "scroll" table, once on the table instead of on every cell. The first and
 * last cells have no outer padding, so the rows line up with the page edge (HSA-673).
 */
const SCROLL_CELLS =
  "[&_td]:px-3 [&_td]:py-1.5 [&_td]:align-top [&_td]:text-body [&_tr[data-muted]_td]:text-muted [&_tbody_tr]:border-b [&_tbody_tr]:border-line [&_td:first-child]:pl-0 [&_td:last-child]:pr-0 [&_th:first-child]:pl-0 [&_th:last-child]:pr-0";

/** A row of a "scroll" table: native table markup, so a long list stays small. Only a phone layout adds roles: its grid would drop the table semantics (Safari). */
function LeanRow({ row, columns, phone }: { row: DataRow; columns: readonly DataColumn[]; phone: boolean }) {
  return (
    <tr id={row.id} role={phone ? "row" : undefined} hidden={row.hidden} data-muted={row.muted || undefined} className={phone ? PHONE_ROW : undefined}>
      {columns.map((column) => {
        const className = [column.align === "end" ? "text-right" : "", phone ? PHONE_CELLS[column.phone ?? "hidden"] : "", column.className ?? ""].filter(Boolean).join(" ");
        return (
          <td key={column.key} role={phone ? "cell" : undefined} className={className || undefined}>
            {row.cells[column.key]}
          </td>
        );
      })}
      {phone && row.phoneLine ? <td role="cell" className="col-span-2 text-label sm:hidden max-sm:py-0!">{row.phoneLine}</td> : null}
    </tr>
  );
}

/** A phone row: two columns (the name, the count), the second line across both. The cells' own padding goes. */
const PHONE_ROW = "max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:gap-x-3 max-sm:gap-y-0.5 max-sm:py-2 [&_td]:max-sm:p-0!";
const PHONE_CELLS = {
  name: "max-sm:col-start-1 max-sm:min-w-0 max-sm:break-words",
  count: "max-sm:col-start-2 max-sm:text-right max-sm:tabular-nums",
  line: "max-sm:col-span-2",
  hidden: "max-sm:hidden",
} as const;

/**
 * A row of a "stack" table (HSA-620): the table styles its rows and cells (`.stack-table` in
 * `globals.css`), so a row carries only its band stripe, and a cell only its column's own classes.
 * A row with a detail is marked `data-joined`: its line is under the detail row (`data-detail`).
 */
function StackRow({ row, columns }: { row: DataRow; columns: readonly DataColumn[] }) {
  const compact = columns.some((column) => column.phone);
  const stripe = row.band === undefined ? undefined : bandStripeClass(row.band);
  return (
    <>
      <tr id={row.id} role="row" hidden={row.hidden} data-muted={row.muted || undefined} data-joined={row.detail ? "" : undefined} data-compact={compact ? "" : undefined} className={stripe}>
        {columns.map((column) => {
          const className = [column.align === "end" ? "sm:text-right" : "", column.className ?? ""].join(" ").trim();
          return (
            <td key={column.key} role="cell" data-label={column.label} data-phone={compact ? (column.phone ?? "hidden") : undefined} className={className || undefined}>
              {row.cells[column.key]}
            </td>
          );
        })}
        {compact && row.phoneLine ? (
          <td role="cell" data-phone="line" className="text-small sm:hidden">
            {row.phoneLine}
          </td>
        ) : null}
      </tr>
      {row.detail && (
        <tr role="row" hidden={row.hidden} data-muted={row.muted || undefined} data-detail="" className={stripe}>
          <td role="cell" colSpan={columns.length}>
            {row.detail}
          </td>
        </tr>
      )}
    </>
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
   * takes no focus (HSA-662): with it, Back on iOS goes to its top. A keyboard scrolls it
   * with the arrow keys from a heading or a link in it. It is `relative`, so an `sr-only` text in a cell
   * stays inside it and never widens the page. Its rows are lean, for a long list: the cell styles
   * sit once on the table, and a row has no band and no detail. A muted row (a song only heard,
   * HSA-581) marks itself, and the table's styles turn its cells grey.
   */
  layout?: "stack" | "scroll";
}) {
  const stack = layout === "stack";
  // A "scroll" table with a phone layout: two lines a row under 640 px, the headings as one wrapped line of sort controls.
  const phone = !stack && columns.some((column) => column.phone);
  const sm = (classes: string) => (stack ? classes : "");
  const phoneOnly = (classes: string) => (phone ? classes : "");
  const table = (
    <table role="table" className={`w-full border-collapse text-small ${stack ? "stack-table max-sm:block" : SCROLL_CELLS} ${phoneOnly("max-sm:block")}`}>
      <caption className="sr-only">{caption}</caption>
      <thead role="rowgroup" className={`${stack ? "bg-surface" : ""} ${sm("max-sm:sr-only")} ${phoneOnly("max-sm:block")}`}>
        <tr role="row" className={phoneOnly("max-sm:flex max-sm:flex-wrap max-sm:gap-x-4 max-sm:border-b-2 max-sm:border-gold")}>
          {columns.map((column) => (
            <th
              key={column.key}
              role="columnheader"
              scope="col"
              aria-sort={column.sort ? (column.sort.sorted ?? "none") : undefined}
              className={`${stack ? "border-b border-line uppercase tracking-wider text-muted" : "border-b-2 border-gold text-body"} px-3 py-2 ${phoneOnly("max-sm:border-b-0 max-sm:px-0")} text-label font-semibold ${column.align === "end" ? "text-right" : "text-left"}`}
            >
              {column.sort?.onSort ? (
                <button type="button" onClick={column.sort.onSort} className={`inline-flex min-h-6 items-center gap-1 underline-offset-3 hover:underline ${column.align === "end" ? "" : "text-left"} ${stack ? "uppercase tracking-wider" : column.sort.sorted ? "text-gold-darker" : ""}`}>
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
      <tbody role="rowgroup" className={`${sm("max-sm:block")} ${phoneOnly("max-sm:block")}`.trim()}>
        {!stack && rows.map((row) => <LeanRow key={row.key} row={row} columns={columns} phone={phone} />)}
        {stack && rows.map((row) => <StackRow key={row.key} row={row} columns={columns} />)}
      </tbody>
    </table>
  );
  if (stack) return <div className="overflow-hidden rounded-card border border-line bg-paper shadow-card">{table}</div>;
  return (
    <div role="region" aria-label={typeof caption === "string" ? caption : undefined} className="relative overflow-x-auto">
      {table}
    </div>
  );
}
