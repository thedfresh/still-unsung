"use client";

import { Fragment, useMemo, useState } from "react";
import { DataTable } from "@/components/ui/data-table";
import { Cell, PhoneLine } from "@/components/ui/list/instant-parts";
import { LIST_ROW_TYPE } from "@/components/ui/styles";
import { FOUND_COLUMNS } from "@/lib/data/wording/search";
import { NAME_KEY, nextDir, sortRows, type InstantColumn, type InstantRow, type SortDir } from "@/lib/lists/instant";

const COLUMNS: InstantColumn[] = [
  { key: NAME_KEY, label: FOUND_COLUMNS.name, firstDir: "asc", className: LIST_ROW_TYPE, phone: "name" },
  { key: "kind", label: FOUND_COLUMNS.kind, firstDir: "asc", className: "sm:w-64 sm:leading-6", phone: "hidden" },
  { key: "shows", label: FOUND_COLUMNS.shows, firstDir: "desc", align: "end", className: `sm:w-20 ${LIST_ROW_TYPE}`, phone: "count" },
  { key: "first", label: FOUND_COLUMNS.first, firstDir: "asc", className: "whitespace-nowrap sm:w-44", phone: "hidden" },
  { key: "last", label: FOUND_COLUMNS.last, firstDir: "desc", className: "whitespace-nowrap sm:w-44", phone: "hidden" },
];

/**
 * A group of records found (HSA-678): the plain table of the song and place lists, most shows
 * first. Every column sorts, in the browser only: the address holds the search and the filter row
 * of the best match, so it has no key for a sort. The server draws every row, so the table and its
 * links work with no JavaScript. On a phone the kind is under the name and the headings are away, as drawn.
 */
export function FoundTable({ caption, rows }: { caption: string; rows: InstantRow[] }) {
  const [state, setState] = useState<{ sort: string; dir: SortDir }>({ sort: "shows", dir: "desc" });
  const sorted = useMemo(() => sortRows(rows, state.sort, state.dir), [rows, state]);
  return (
    <div className="max-sm:[&_thead]:hidden">
      <DataTable
        caption={caption}
        layout="scroll"
        columns={COLUMNS.map((column) => ({
          ...column,
          sort: { onSort: () => setState({ sort: column.key, dir: nextDir(state, column) }), sorted: state.sort === column.key ? (state.dir === "asc" ? "ascending" : "descending") : null },
        }))}
        rows={sorted.map((row) => ({
          key: row.key,
          cells: Object.fromEntries(
            COLUMNS.map((column) => [
              column.key,
              <Fragment key={column.key}>
                <Cell cell={row.cells[column.key] ?? ""} />
                {/* The number's unit, for a screen reader on a phone, where the heading is not beside it. */}
                {row.phone && column.phone === "count" && <span className="sr-only sm:hidden"> {row.phone.unit}</span>}
              </Fragment>,
            ]),
          ),
          phoneLine: row.phone && <PhoneLine line={row.phone.line} />,
        }))}
      />
    </div>
  );
}
