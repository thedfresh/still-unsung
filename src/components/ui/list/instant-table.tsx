"use client";

import { useAddressQuery, useReloadAt } from "@/components/ui/page-address";
import { Fragment, useDeferredValue, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { DataTable, type DataColumn, type DataRow } from "@/components/ui/data-table";
import { countedShown, holdsSearch, instantHref, nextDir, searchKey, sortRows, type InstantColumn, type InstantRow, type InstantState, type SortDir } from "@/lib/lists/instant";
import { ChoiceLinks, choiceSearch, type ChoiceField } from "./choice-links";
import { FilterBar } from "./filter-bar";
import { Cell, NoScriptForm, PhoneLine, useAddressState, type PickField } from "./instant-parts";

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
  /** The pills that pick one name: the server reads the list again with the pick. */
  picks?: PickField[];
  /** The words of the count: one and many, such as "song" and "songs". */
  noun: [string, string];
  /** A short note over the table, such as what the counts cover (HSA-442). */
  note?: string;
  /** Quick choices under the filter bar, as links (HSA-682): the server reads the list again. */
  choices?: ChoiceField;
}

/**
 * An instant list (HSA-443, HSA-673): the whole list as one plain table under one filter bar: a
 * search field that filters the rows as you type, then the pills, then the count at the right.
 * The headings sort. All of that runs in the browser, with no request to the server: the rows only
 * hide and move. A pill picks one name from a list, and the server reads the list again. The
 * address keeps the state (`history.replaceState`), so a shared link, a reload or Back gives the
 * same view, and typing adds no step to Back.
 *
 * The server renders the same view first, so the table is in the HTML with no JavaScript: the form
 * is then a plain GET form, and selects stand in for the pills and the heading buttons.
 */
export function InstantTable({ path, caption, searchLabel, columns, rows, defaults, picks = [], noun, note, choices }: InstantTableProps) {
  const reloadAt = useReloadAt();
  const params = useAddressQuery();
  const [state, setState] = useState(useAddressState(columns, defaults));
  // The state now, for a reload that runs after a pause: the search may change while it waits.
  const latest = useRef(state);
  const [pending, startTransition] = useTransition();

  // Typing stays quick on a long list: the rows follow the box a moment later.
  const q = useDeferredValue(state.q);
  const keys = useMemo(() => new Map(rows.map((row) => [row.key, searchKey(row.names)])), [rows]);
  const sorted = useMemo(() => sortRows(rows, state.sort, state.dir), [rows, state.sort, state.dir]);
  const shown = useMemo(() => new Set(sorted.filter((row) => holdsSearch(keys.get(row.key) ?? [], q)).map((row) => row.key)), [sorted, keys, q]);

  /** Change the state and write it to the address, replacing the current step of the history. */
  function update(next: Partial<InstantState>) {
    const merged = { ...latest.current, ...next };
    latest.current = merged;
    setState(merged);
    window.history.replaceState(null, "", instantHref(path, window.location.search, merged, defaults));
  }

  /** Pick a name of a pick pill, or clear it (""): the server reads the list again, keeping the state. */
  function pickName(name: string, value: string) {
    const search = new URLSearchParams(window.location.search);
    if (value) search.set(name, value);
    else search.delete(name);
    // A pick and a quick choice that clears it are never both on: a new pick, or its ×, clears the choice.
    if (choices?.clears.includes(name)) search.delete(choices.name);
    const href = instantHref(path, `?${search.toString()}`, latest.current, defaults);
    startTransition(() => reloadAt(href));
  }

  // A reload writes the address it started with when it ends. Typing during it changed the state
  // since, so write the state now again, or a reload or Back would show the older view.
  const wasPending = useRef(false);
  useEffect(() => {
    if (wasPending.current && !pending) window.history.replaceState(null, "", instantHref(path, window.location.search, latest.current, defaults));
    wasPending.current = pending;
  }, [pending, path, defaults]);

  // The name each pick pill holds: the address's value, when it is one of the pill's names.
  const picked = new Map(picks.map((field) => [field.name, field.options.find((option) => option.value === params.get(field.name))]));
  // Any search, sort or pick away from the plain list: "Reset all filters" shows.
  const filtered = state.q !== "" || state.sort !== defaults.sort || [...picked.values()].some((option) => option !== undefined) || (choices?.on ?? null) !== null;

  /** Back to the plain list: a pick needs a reload, the rest only the state. */
  function reset() {
    const plain = { q: "", sort: defaults.sort, dir: defaults.dir };
    latest.current = { ...latest.current, ...plain };
    setState(latest.current);
    if ([...picks.map((field) => field.name), ...(choices ? [choices.name] : [])].some((name) => (params.get(name) ?? "") !== "")) startTransition(() => reloadAt(path));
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
      <FilterBar id={id} formId={formId} caption={caption} searchLabel={searchLabel} q={state.q} picks={picks} picked={picked} count={count} noun={noun} resetHref={filtered ? path : null} onSearch={(q) => update({ q })} onPick={pickName} onReset={reset} />
      {choices && (
        <ChoiceLinks
          field={choices}
          hrefOf={(value) => instantHref(path, choiceSearch(choices, value, params.toString()), state, defaults)}
          onChoose={(value) => {
            // The address now, with the search typed since the page drew: the server reads the list again.
            const href = instantHref(path, choiceSearch(choices, value, window.location.search), latest.current, defaults);
            startTransition(() => reloadAt(href));
          }}
        />
      )}
      {/* With no JavaScript: the selects that stand in for the pills and the headings. The search field belongs to this form too (`form`). */}
      <form id={formId} action={path} method="get" aria-busy={pending || undefined} onSubmit={(event) => event.preventDefault()}>
        {/* The choice on stays on when the form sends a sort or a pick; a pick it clears wins on the server. */}
        {choices?.on && <input type="hidden" name={choices.name} value={choices.on} />}
        <NoScriptForm id={id} columns={columns} state={state} picks={picks} values={params} />
      </form>
      {note && <p className="text-small text-body">{note}</p>}
      <DataTable caption={caption} columns={dataColumns} rows={dataRows} layout="scroll" />
    </div>
  );
}
