"use client";

import { useAddressPath, useAddressQuery } from "@/components/ui/page-address";
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { DataTable, type DataColumn, type DataRow } from "@/components/ui/data-table";
import { INSTANT_SORT_WORDS } from "@/lib/data/wording/lists";
import { keptParams, nextDir, sortHref, sortRows, type InstantColumn, type InstantState, type SortDir } from "@/lib/lists/instant";
import { NoScriptForm, useAddressState } from "./instant-parts";

/** A column of a sorted table: every column sorts, so each has the direction of its first tap. */
export interface SortColumn extends InstantColumn {
  firstDir: SortDir;
}

/** A row of a sorted table: its cells, drawn on the server, and the number each column sorts by. */
export interface SortRow extends DataRow {
  values: Record<string, number | null>;
}

type Sort = Pick<InstantState, "sort" | "dir">;

interface SortSetup {
  columns: readonly SortColumn[];
  /** The table's own order (a date, the order played): its first view, and the order of ties. */
  defaults: Sort;
  /** The section the no-script form comes back to, such as "shows-section". */
  anchor: string;
}

interface SortControl {
  state: Sort;
  sortBy: (column: SortColumn) => void;
}

const SortContext = createContext<SortControl | null>(null);

/** The sort the address holds, and a tap that sorts in the page and writes the address (`history.replaceState`). */
function useSort({ columns, defaults }: SortSetup): SortControl {
  const address = useAddressState(columns, defaults, "tab", [""]);
  const [state, setState] = useState<Sort>({ sort: address.sort, dir: address.dir });
  return {
    state,
    sortBy(column) {
      const next = { sort: column.key, dir: nextDir(state, column) };
      setState(next);
      window.history.replaceState(null, "", sortHref(window.location.pathname, window.location.search, window.location.hash, next, defaults));
    },
  };
}

/**
 * The controls that stand in for the headings: under 640 px the headings are hidden, so a line of
 * buttons sorts; with no JavaScript a sort select and a button send a plain GET form, which keeps
 * the address's other parameters and comes back to the section.
 */
function SortControls({ setup, control }: { setup: SortSetup; control: SortControl }) {
  const path = useAddressPath();
  const params = useAddressQuery();
  const { state, sortBy } = control;
  const id = `${setup.anchor}-sort`;
  return (
    <>
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-small sm:hidden">
        <span>{INSTANT_SORT_WORDS.sortBy}:</span>
        {setup.columns.map((column) => {
          const on = state.sort === column.key;
          return (
            <button key={column.key} type="button" onClick={() => sortBy(column)} aria-pressed={on} className="inline-flex min-h-6 items-center gap-1 text-gold-darker underline aria-pressed:font-semibold aria-pressed:text-ink">
              {column.label}
              {on && <span aria-hidden="true">{state.dir === "asc" ? "▲" : "▼"}</span>}
              {on && <span className="sr-only">{state.dir === "asc" ? ` (${INSTANT_SORT_WORDS.up})` : ` (${INSTANT_SORT_WORDS.down})`}</span>}
            </button>
          );
        })}
      </p>
      <form action={`${path}#${setup.anchor}`} method="get">
        {keptParams(params.toString()).map(([name, value]) => (
          <input key={`${name}=${value}`} type="hidden" name={name} value={value} />
        ))}
        <NoScriptForm id={id} columns={setup.columns} state={{ q: "", tab: "", ...state }} picks={[]} />
      </form>
    </>
  );
}

/**
 * Several tables that sort as one (HSA-557), such as the sets of a show: one sort in the address,
 * one line of controls above them. Each `SortTable` inside takes its sort from here.
 */
export function SortScope({ children, ...setup }: SortSetup & { children: ReactNode }) {
  const control = useSort(setup);
  return (
    <SortContext.Provider value={control}>
      <SortControls setup={setup} control={control} />
      {children}
    </SortContext.Provider>
  );
}

/**
 * A table on a record page that sorts in the browser (HSA-557), as the instant lists do (HSA-443):
 * every row is in the page, and a tap on a heading sorts by that column with no request; a second
 * tap reverses. Ties keep the table's own order. The address keeps the sort, so a shared link
 * gives the same view, and the server draws that view first. The rows keep their marks: a muted
 * row stays grey and a show keeps its band stripe. Inside a `SortScope` the scope holds the sort.
 */
export function SortTable({ caption, rows, ...setup }: SortSetup & { caption: string; rows: readonly SortRow[] }) {
  const own = useSort(setup);
  const scope = useContext(SortContext);
  const control = scope ?? own;
  const { state, sortBy } = control;
  const sorted = useMemo(() => sortRows(rows, state.sort, state.dir, setup.defaults.sort), [rows, state.sort, state.dir, setup.defaults.sort]);
  const columns: DataColumn[] = setup.columns.map((column) => ({
    key: column.key,
    label: column.label,
    align: column.align,
    className: column.className,
    phone: column.phone,
    sort: { onSort: () => sortBy(column), sorted: state.sort === column.key ? (state.dir === "asc" ? "ascending" : "descending") : null },
  }));
  return (
    <div className="flex flex-col gap-2">
      {!scope && <SortControls setup={setup} control={control} />}
      <DataTable caption={caption} columns={columns} rows={sorted} />
    </div>
  );
}
