"use client";

import { useAddressQuery, useReloadAt } from "@/components/ui/page-address";
import { Fragment, useDeferredValue, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { DataTable, type DataColumn, type DataRow } from "@/components/ui/data-table";
import { LIST_HEADING } from "@/components/ui/styles";
import { countedShown, holdsSearch, inTab, instantHref, nextDir, searchKey, shownGroups, sortRows, type InstantColumn, type InstantGroup, type InstantRow, type InstantState, type SortDir } from "@/lib/lists/instant";
import { FilterBar } from "./filter-bar";
import { Cell, Groups, NoScriptForm, PhoneLine, useAddressState, type PickField, type TabSet } from "./instant-parts";

export { RESET_FILTERS } from "./filter-bar";

export interface InstantTableProps {
  /** The list's path, such as "/songs". */
  path: string;
  /** The table's name for a screen reader, and the search form's. */
  caption: string;
  searchLabel: string;
  columns: InstantColumn[];
  rows: InstantRow[];
  /** The plain sort and its direction: what the address leaves out. */
  defaults: { sort: string; dir: SortDir };
  tabs?: TabSet;
  /** The pills that pick one name: the server reads the list again with the pick. */
  picks?: PickField[];
  /** The words of the count: one and many, such as "song" and "songs". */
  noun: [string, string];
  /** A short note under the form, such as what the counts cover. */
  note?: string;
  /** Groups listed between the search and the table (HSA-489): they follow the search and the sort. */
  groups?: { heading: string; intro?: string; items: InstantGroup[] };
  /** A heading over the table, when groups come before it. */
  tableHeading?: string;
}

/**
 * An instant list (HSA-443): the whole list in one table under one filter bar (user, 2026-12-23):
 * a search field that filters the rows as you type, then the pills, then the count at the right.
 * The first pill holds a few choices (`tabs`); the headings sort. All of that runs in the browser,
 * with no request to the server: the rows only hide and move. A `picks` pill picks one name from a
 * list, and the server reads the list again. The address keeps the state
 * (`history.replaceState`), so a shared link, a reload or Back gives the same view, and typing adds
 * no step to Back.
 *
 * The server renders the same view first, so the table is in the HTML with no JavaScript: the form
 * is then a plain GET form, and selects stand in for the pills and the heading buttons.
 */
export function InstantTable({ path, caption, searchLabel, columns, rows, defaults, tabs, picks = [], noun, note, groups, tableHeading }: InstantTableProps) {
  const reloadAt = useReloadAt();
  const params = useAddressQuery();
  const tabParam = tabs?.param ?? "tab";
  const [state, setState] = useState(useAddressState(columns, defaults, tabParam, tabs?.options.map((tab) => tab.value) ?? [""]));
  // The state now, for a reload that runs after a pause: the search may change while it waits.
  const latest = useRef(state);
  const [pending, startTransition] = useTransition();

  // Typing stays quick on a long list: the rows follow the box a moment later.
  const q = useDeferredValue(state.q);
  const keys = useMemo(() => new Map(rows.map((row) => [row.key, searchKey(row.names)])), [rows]);
  const sorted = useMemo(() => sortRows(rows, state.sort, state.dir), [rows, state.sort, state.dir]);
  const shown = useMemo(() => new Set(sorted.filter((row) => inTab(row, state.tab) && holdsSearch(keys.get(row.key) ?? [], q)).map((row) => row.key)), [sorted, keys, state.tab, q]);

  /** Change the state and write it to the address, replacing the current step of the history. */
  function update(next: Partial<InstantState>) {
    const merged = { ...latest.current, ...next };
    latest.current = merged;
    setState(merged);
    window.history.replaceState(null, "", instantHref(path, window.location.search, merged, defaults, tabParam));
  }

  /** Pick a name of a pick pill, or clear it (""): the server reads the list again, keeping the state. */
  function pickName(name: string, value: string) {
    const search = new URLSearchParams(window.location.search);
    if (value) search.set(name, value);
    else search.delete(name);
    const href = instantHref(path, `?${search.toString()}`, latest.current, defaults, tabParam);
    startTransition(() => reloadAt(href));
  }

  // A reload writes the address it started with when it ends. Typing during it changed the state
  // since, so write the state now again, or a reload or Back would show the older view.
  const wasPending = useRef(false);
  useEffect(() => {
    if (wasPending.current && !pending) window.history.replaceState(null, "", instantHref(path, window.location.search, latest.current, defaults, tabParam));
    wasPending.current = pending;
  }, [pending, path, defaults, tabParam]);

  // The name each pick pill holds: the address's value, when it is one of the pill's names.
  const picked = new Map(picks.map((field) => [field.name, field.options.find((option) => option.value === params.get(field.name))]));
  // Any search, choice, sort or pick away from the plain list: "Reset all filters" shows.
  const filtered = state.q !== "" || state.tab !== "" || state.sort !== defaults.sort || [...picked.values()].some((option) => option !== undefined);

  /** Back to the plain list: a pick needs a reload, the rest only the state. */
  function reset() {
    const plain = { q: "", tab: "", sort: defaults.sort, dir: defaults.dir };
    latest.current = { ...latest.current, ...plain };
    setState(latest.current);
    if (picks.some((field) => (params.get(field.name) ?? "") !== "")) startTransition(() => reloadAt(path));
    else window.history.replaceState(null, "", path);
  }

  const count = countedShown(rows, shown);
  const dataColumns: DataColumn[] = columns.map((column) => ({
    ...column,
    sort: column.firstDir ? { onSort: () => update({ sort: column.key, dir: nextDir(state, column) }), sorted: state.sort === column.key ? (state.dir === "asc" ? "ascending" : "descending") : null } : undefined,
  }));
  const dataRows: DataRow[] = sorted.map((row) => ({
    key: row.key,
    hidden: !shown.has(row.key),
    muted: row.muted,
    cells: Object.fromEntries(
      columns.map((column) => [
        column.key,
        <Fragment key={column.key}>
          <Cell cell={row.cells[column.key] ?? ""} muted={row.muted} />
          {/* The number's unit, for a screen reader on a phone, where the column heading is not beside it. */}
          {row.phone && column.phone === "count" && <span className="sr-only sm:hidden"> {row.phone.unit}</span>}
        </Fragment>,
      ]),
    ),
    phoneLine: row.phone && row.phone.line.length > 0 ? <PhoneLine line={row.phone.line} muted={row.muted} /> : undefined,
  }));
  const id = `${path.slice(1)}-search`;
  const formId = `${id}-form`;

  return (
    <div className="flex flex-col gap-3">
      <FilterBar id={id} formId={formId} caption={caption} searchLabel={searchLabel} q={state.q} tab={state.tab} tabs={tabs} tabParam={tabParam} picks={picks} picked={picked} count={count} noun={noun} resetHref={filtered ? path : null} onSearch={(q) => update({ q })} onTab={(tab) => update({ tab })} onPick={pickName} onReset={reset} />
      {/* With no JavaScript: the selects that stand in for the pills and the headings. The search field belongs to this form too (`form`). */}
      <form id={formId} action={path} method="get" aria-busy={pending || undefined} onSubmit={(event) => event.preventDefault()}>
        <NoScriptForm id={id} columns={columns} state={state} tabs={tabs} picks={picks} values={params} />
      </form>
      {groups && <Groups id={`${id}-groups`} heading={groups.heading} intro={groups.intro} groups={shownGroups(groups.items, rows, shown, state.sort, state.dir)} />}
      {tableHeading && (
        <h2 id={`${id}-table`} className={LIST_HEADING}>
          {tableHeading}
        </h2>
      )}
      {note && <p className="text-small text-body">{note}</p>}
      <DataTable caption={caption} columns={dataColumns} rows={dataRows} layout="scroll" />
    </div>
  );
}
