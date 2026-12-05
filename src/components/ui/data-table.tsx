import type { ReactNode } from "react";

/** A column of a `DataTable`: its key in each row, its heading, and how its cells line up. */
export interface DataColumn {
  key: string;
  label: string;
  /** Numbers line up on the right from 640 px up. */
  align?: "start" | "end";
  /** Extra classes for the column's cells, such as a width or `whitespace-nowrap`. */
  className?: string;
}

/** A row of a `DataTable`: a stable key and one cell for each column key. */
export interface DataRow {
  key: string;
  cells: Record<string, ReactNode>;
}

/**
 * A dense table (round 3), such as a song's performances: small type, one line a row, a quiet
 * header. Under 640 px each row becomes one block and each cell starts with its column's label,
 * so nothing scrolls sideways. The header row stays in the markup for screen readers. Explicit roles keep the table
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
                className={`border-b border-line px-3 py-2 text-label font-semibold uppercase tracking-wider text-muted ${column.align === "end" ? "text-right" : "text-left"}`}
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup" className="max-sm:block">
          {rows.map((row) => (
            <tr key={row.key} role="row" className="border-b border-line last:border-b-0 max-sm:block max-sm:px-3.5 max-sm:py-2.5">
              {columns.map((column) => (
                <td
                  key={column.key}
                  role="cell"
                  data-label={column.label}
                  className={`px-3 py-1.5 align-top text-body max-sm:block max-sm:p-0 max-sm:before:mr-1 max-sm:before:text-muted max-sm:before:content-[attr(data-label)_':_'_/_''] ${column.align === "end" ? "sm:text-right" : ""} ${column.className ?? ""}`}
                >
                  {row.cells[column.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
