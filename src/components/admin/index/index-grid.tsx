import type { ReactNode } from "react";
import { ADMIN_CARD_CLASS, SELECTED_ROW_CLASS } from "@/components/admin/ui/styles";
import type { SortDir } from "@/lib/lists/instant";

/**
 * The grid of an admin index (HSA-530): one white card, the column names on a pale strip, then one
 * row of 44 px per record. The header and every row take one grid template, built from one list of
 * columns, so every column lines up. Numbers are right-aligned in tabular figures. The row of the
 * record last opened (`at` in the address) is tinted in its band's colour; `useScrollToRow` finds
 * it by its id, `row-<id>`. It is a table to a screen reader: each cell has its column's name.
 */

export interface GridColumn {
  key: string;
  /** The column's name in the header strip. */
  label: string;
  /** The column's track in the grid template, as the browser writes it back: "150px", "minmax(0px, 1fr)". */
  width: string;
  /** A number column: right-aligned, in tabular figures. */
  numeric?: boolean;
}

export interface GridRow {
  id: number;
  /** The band theme class (`bandThemeClass`), so the row last opened takes its band's tint. */
  theme?: string;
  /** The cells, by column key. A missing cell is empty. */
  cells: Readonly<Record<string, ReactNode>>;
}

/** The one grid template of an index: the columns' tracks in order. */
export function gridTemplate(columns: readonly GridColumn[]): string {
  return columns.map((column) => column.width).join(" ");
}

/**
 * The link that opens a row's record: it covers the whole row, so a tap anywhere opens it. Another
 * control in the row sits above it with `ROW_ABOVE_CLASS`.
 */
export const ROW_LINK_CLASS = "font-semibold text-ink no-underline after:absolute after:inset-0 hover:underline focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ink";
export const ROW_ABOVE_CLASS = "relative z-10";

const LINE_CLASS = "grid items-center gap-x-4 px-5";
const cellClass = (column: GridColumn) => `min-w-0 ${column.numeric ? "text-right tabular-nums" : ""}`;

/** The sort of a grid (HSA-548): the column in force and its direction, the columns that sort, and a tap on a heading. */
export interface GridSortControl {
  key: string;
  dir: SortDir;
  keys: readonly string[];
  onSort: (key: string) => void;
}

/** A column's heading: with a sort, a button that sorts the grid by the column, with an arrow on the column in force. */
function HeaderCell({ column, sort }: { column: GridColumn; sort: GridSortControl | undefined }) {
  if (!sort || !sort.keys.includes(column.key)) {
    return (
      <span role="columnheader" className={cellClass(column)}>
        {column.label}
      </span>
    );
  }
  const on = sort.key === column.key;
  return (
    <span role="columnheader" aria-sort={on ? (sort.dir === "asc" ? "ascending" : "descending") : "none"} className={cellClass(column)}>
      <button
        type="button"
        onClick={() => sort.onSort(column.key)}
        className={`inline-flex min-h-10 max-w-full items-center gap-1 text-left font-semibold hover:text-ink focus-visible:outline-2 focus-visible:outline-ink ${column.numeric ? "flex-row-reverse" : ""} ${on ? "text-ink" : ""}`}
      >
        <span className="truncate">{column.label}</span>
        <span aria-hidden="true" className="w-3 shrink-0 text-center">
          {on ? (sort.dir === "desc" ? "↓" : "↑") : ""}
        </span>
      </button>
    </span>
  );
}

/**
 * The grid of an index: the header strip and a row for each record. `current` is the row last
 * opened. With `sort`, each heading of `sort.keys` sorts the grid (HSA-548).
 */
export function IndexGrid({ label, columns, rows, current, sort }: { label: string; columns: readonly GridColumn[]; rows: readonly GridRow[]; current: number | null; sort?: GridSortControl }) {
  const style = { gridTemplateColumns: gridTemplate(columns) };
  return (
    // `shrink-0`: the card clips (`overflow-hidden`), so as a flex item it could shrink to the space left
    // and cut off its own rows, and the index around it would never scroll (the iPad showed 10 of 50).
    <div role="table" aria-label={label} aria-rowcount={rows.length + 1} className={`${ADMIN_CARD_CLASS} shrink-0`}>
      <div role="row" style={style} className={`${LINE_CLASS} h-10 border-b border-hairline bg-index-head text-small font-semibold text-ground-muted`}>
        {columns.map((column) => (
          <HeaderCell key={column.key} column={column} sort={sort} />
        ))}
      </div>
      {rows.map((row) => {
        const isCurrent = row.id === current;
        return (
          <div
            key={row.id}
            id={`row-${row.id}`}
            role="row"
            data-current={isCurrent || undefined}
            style={style}
            // A row out of view skips its layout and paint (`content-visibility`): a grid of thousands of rows stays quick (HSA-548).
            className={`${LINE_CLASS} relative h-11 border-b border-hairline [contain-intrinsic-size:auto_44px] [content-visibility:auto] last:border-b-0 ${row.theme ?? ""} ${isCurrent ? SELECTED_ROW_CLASS : "hover:bg-panel"}`}
          >
            {columns.map((column) => (
              <span key={column.key} role="cell" className={cellClass(column)}>
                {row.cells[column.key] ?? null}
              </span>
            ))}
          </div>
        );
      })}
    </div>
  );
}

/**
 * The progress cell (HSA-530): a bar and "N of M". The bar is a meter for a screen reader. With
 * nothing to do (`of` is 0), the cell is a dash.
 */
export function ProgressCell({ done, of, label }: { done: number; of: number; label: string }) {
  if (of === 0) {
    return (
      <span className="text-ground-muted">
        <span aria-hidden="true">—</span>
        <span className="sr-only">nothing to document</span>
      </span>
    );
  }
  const percent = Math.round((100 * done) / of);
  return (
    <span className="flex items-center gap-2">
      <span role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={of} aria-valuenow={done} aria-valuetext={`${done} of ${of}`} className="block h-2 flex-1 overflow-hidden rounded-full bg-hairline">
        <span className="block h-2 bg-kind-words" style={{ width: `${percent}%` }} />
      </span>
      <span aria-hidden="true" className="w-14 shrink-0 text-small tabular-nums text-ground-muted">
        {done} of {of}
      </span>
    </span>
  );
}

/**
 * The scroll of an index grid (HSA-548). At 900 px and wider the index page stays still: the grid
 * takes the room left under the title, the search and the chips, and scrolls on its own, with its
 * header row in view. The card clips with `overflow: clip`, not `hidden`: a card that hides its
 * overflow is a scroll box of its own, and the header row would stick to it, not to this scroll.
 * Under 900 px the whole page scrolls, as before.
 */
export const GRID_SCROLL_CLASS =
  "split:min-h-0 split:flex-1 split:overflow-y-auto split:overscroll-contain split:rounded-admin-card split:[&>[role=table]]:overflow-clip split:[&>[role=table]>[role=row]:first-child]:sticky split:[&>[role=table]>[role=row]:first-child]:top-0 split:[&>[role=table]>[role=row]:first-child]:z-20";

export function GridScroll({ children }: { children: ReactNode }) {
  return (
    <div data-grid-scroll className={GRID_SCROLL_CLASS}>
      {children}
    </div>
  );
}
