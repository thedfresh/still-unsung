"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useDeferredValue, useEffect, useMemo, useRef, useState, useTransition, type FormEvent } from "react";
import { DataTable, type DataColumn, type DataRow } from "@/components/ui/data-table";
import { CONTROL, FIELD, LINK } from "@/components/ui/styles";
import { shownCountText } from "@/lib/data/wording/lists";
import { countedShown, holdsSearch, inTab, instantHref, SEARCH_MAX, nextDir, searchKey, shownGroups, sortRows, type InstantColumn, type InstantGroup, type InstantRow, type InstantState, type SortDir } from "@/lib/lists/instant";
import { Cell, Groups, NoScriptSort, ServerFields, Tabs, useAddressState, type ServerField, type TabSet } from "./instant-parts";
import { LIVE_WAIT_MS } from "./live-form";

/** The words of the link that clears a list's search, tab, sort and filters. */
export const RESET_FILTERS = "Reset all filters";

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
  serverFields?: ServerField[];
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
 * An instant list (HSA-443): the whole list in one table, with a search box that filters the rows
 * as you type, tabs, and headings that sort. All of it runs in the browser, with no request to the
 * server: the rows only hide and move. The address keeps the state (`history.replaceState`), so a
 * shared link, a reload or Back gives the same view, and typing adds no step to Back.
 *
 * The server renders the same view first, so the table is in the HTML with no JavaScript: the form
 * is then a plain GET form, and a sort select stands in for the heading buttons. A `serverFields`
 * box (a name the server looks up) reloads the list from the server after a pause.
 */
export function InstantTable({ path, caption, searchLabel, columns, rows, defaults, tabs, serverFields = [], noun, note, groups, tableHeading }: InstantTableProps) {
  const router = useRouter();
  const params = useSearchParams();
  const tabParam = tabs?.param ?? "tab";
  const [state, setState] = useState(useAddressState(columns, defaults, tabParam, tabs?.options.map((tab) => tab.value) ?? [""]));
  // The state now, for a reload that runs after a pause: the search may change while it waits.
  const latest = useRef(state);
  const [pending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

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

  /** Reload the list from the server with the form's server fields, keeping the state. */
  function reload(form: HTMLFormElement) {
    clearTimeout(timer.current);
    const search = new URLSearchParams(window.location.search);
    const data = new FormData(form);
    for (const field of serverFields) {
      const value = String(data.get(field.name) ?? "").trim();
      if (value) search.set(field.name, value);
      else search.delete(field.name);
    }
    const href = instantHref(path, `?${search.toString()}`, latest.current, defaults, tabParam);
    startTransition(() => router.replace(href, { scroll: false }));
  }

  // A reload writes the address it started with when it ends. Typing during it changed the state
  // since, so write the state now again, or a reload or Back would show the older view.
  const wasPending = useRef(false);
  useEffect(() => {
    if (wasPending.current && !pending) window.history.replaceState(null, "", instantHref(path, window.location.search, latest.current, defaults, tabParam));
    wasPending.current = pending;
  }, [pending, path, defaults, tabParam]);

  function onServerField(form: HTMLFormElement | null) {
    clearTimeout(timer.current);
    if (form) timer.current = setTimeout(() => reload(form), LIVE_WAIT_MS);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (serverFields.length > 0) reload(event.currentTarget);
  }

  // Any search, tab, sort or server box away from the plain list: "Reset all filters" shows.
  const filtered = state.q !== "" || state.tab !== "" || state.sort !== defaults.sort || serverFields.some((field) => (params.get(field.name) ?? "") !== "");

  /** Back to the plain list: the server boxes need a reload, the rest only the state. */
  function reset() {
    clearTimeout(timer.current);
    const plain = { q: "", tab: "", sort: defaults.sort, dir: defaults.dir };
    latest.current = { ...latest.current, ...plain };
    setState(latest.current);
    if (serverFields.some((field) => (params.get(field.name) ?? "") !== "")) startTransition(() => router.replace(path, { scroll: false }));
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
    cells: Object.fromEntries(columns.map((column) => [column.key, <Cell key={column.key} cell={row.cells[column.key] ?? ""} muted={row.muted} />])),
  }));
  const id = `${path.slice(1)}-search`;
  const formId = `${id}-form`;

  return (
    <div className="flex flex-col gap-3">
      {/* The search row stays in view on a phone while the table scrolls under it. */}
      <div role="search" aria-label={caption} className="sticky top-0 z-10 -mx-4 flex flex-col gap-1 bg-paper px-4 py-2 sm:-mx-6 sm:px-6">
        <div className="flex flex-wrap items-end gap-x-4 gap-y-1">
          <div className={FIELD}>
            <label htmlFor={id}>{searchLabel}</label>
            <input id={id} form={formId} type="search" name="q" value={state.q} maxLength={SEARCH_MAX} autoComplete="off" onChange={(event) => update({ q: event.target.value })} className={CONTROL} />
          </div>
          <p role="status" aria-live="polite" className="py-2 text-small text-body">
            {shownCountText(count.shown, count.total, noun[0], noun[1])}
          </p>
          {filtered && (
            <a
              href={path}
              onClick={(event) => {
                event.preventDefault();
                reset();
              }}
              className={`${LINK} py-2 text-small`}
            >
              {RESET_FILTERS}
            </a>
          )}
        </div>
        {tabs && <Tabs form={formId} tabs={tabs} current={state.tab} hrefOf={(tab) => instantHref(path, `?${params.toString()}`, { ...state, tab }, defaults, tabParam)} onPick={(tab) => update({ tab })} />}
      </div>
      {/* The boxes the server filters on, under the search row. The search box belongs to this form too (`form`). */}
      <form id={formId} action={path} method="get" aria-busy={pending || undefined} onSubmit={onSubmit} className="flex flex-col gap-2">
        {serverFields.length > 0 && <ServerFields id={id} fields={serverFields} values={params} onType={onServerField} />}
        <NoScriptSort id={id} columns={columns} state={state} />
      </form>
      {groups && <Groups id={`${id}-groups`} heading={groups.heading} intro={groups.intro} groups={shownGroups(groups.items, rows, shown, state.sort, state.dir)} />}
      {tableHeading && (
        <h2 id={`${id}-table`} className="text-lead font-semibold text-band-ink">
          {tableHeading}
        </h2>
      )}
      {note && <p className="text-small text-body">{note}</p>}
      <DataTable caption={caption} columns={dataColumns} rows={dataRows} layout="scroll" />
    </div>
  );
}
