"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { FilterChip } from "@/components/admin/index/filter-chips";
import { PUBLIC_OPTIONS } from "@/components/admin/index/index-parts";
import { INDEX_AT, indexParams, recordFromIndexHref } from "@/lib/admin-index";
import { BAND_GROUP_LABELS, BAND_GROUPS, type BandGroup } from "@/lib/band-group";
import { groupThemeClass } from "@/lib/band-theme";
import { parseId } from "@/lib/ids";
import { foldedNames, GRID_PARAMS, gridHref, gridParams, gridStateOf, nextGridDir, shownGridRows, type GridSpec, type GridState } from "@/lib/lists/grid";

/**
 * The address and the state of an admin index grid (HSA-530, HSA-548). The whole index is in the
 * browser: the search, the chips and the sort filter and sort its rows there, with no request. The
 * address keeps them (`history.replaceState`), so a reload, a shared link or Back from a record
 * opens the grid as it was. The last state is kept for the browser session too (HSA-406): the
 * index opened by its plain link comes back as it was left.
 */
export interface IndexAddress {
  params: URLSearchParams;
  /** The row last opened, or null. */
  at: number | null;
  /** The grid's state now. */
  state: GridState;
  /** The params the server reads (a place, a band, a deleted record): no search, chip or sort. */
  readParams: URLSearchParams;
  /** The index with one chip set (or removed, with null): a link that works with no JavaScript. */
  withParam: (name: string, value: string | null) => string;
  /** Change the state, in the page and in the address. */
  update: (next: Partial<GridState>) => void;
  /** Open an address of this index in the page: a chip's link. */
  navigate: (href: string) => void;
  /** Sort by a column: the other way when it is the sort in force. */
  sortBy: (key: string) => void;
  /** The address of a record opened from the index. */
  rowHref: (id: number) => string;
  /** A chip that sets a filter to "1", or clears it when on. */
  toggle: (name: string, label: string, on: boolean, tint: string) => FilterChip;
}

/** Where an index's last state is kept for the browser session (HSA-406). */
const storeKey = (index: string) => `admin-list:${index}`;

function remember(index: string, search: string): void {
  try {
    if (search) sessionStorage.setItem(storeKey(index), search);
    else sessionStorage.removeItem(storeKey(index));
  } catch {
    // Storage is off: the grid still works, it only forgets.
  }
}

/** The address of the index at `index` (`/admin/shows`) and its grid's state, from the page's search params. */
export function useIndexAddress<R>(index: string, spec: GridSpec<R>): IndexAddress {
  const params = useSearchParams();
  const at = parseId(params.get(INDEX_AT) ?? "");
  const [state, setState] = useState(() => gridStateOf(params, spec));
  const latest = useRef(state);
  // The addresses this hook wrote: the router may report one late, after a newer key was typed, so
  // any of them is ours. Only a change of the address by another way (a link) resets the state.
  const written = useRef(new Set([params.toString()]));
  const search = params.toString();
  useEffect(() => {
    if (written.current.has(search)) return;
    written.current = new Set([search]);
    const next = gridStateOf(new URLSearchParams(search), spec);
    latest.current = next;
    setState(next);
  }, [search, spec]);

  const write = useCallback(
    (next: GridState) => {
      latest.current = next;
      setState(next);
      const href = gridHref(index, window.location.search, next, spec);
      written.current.add(href.includes("?") ? href.slice(href.indexOf("?") + 1) : "");
      window.history.replaceState(window.history.state, "", href);
      remember(index, gridParams("", next, spec).toString());
    },
    [index, spec],
  );

  // Back on the index by its plain link: put the last state of the session back in the address;
  // the address change then sets the state (the effect above). This goes through the router: a
  // `history.replaceState` here comes before the router listens to it, so the page would not see it.
  const router = useRouter();
  useEffect(() => {
    if (search !== "") return;
    try {
      const saved = sessionStorage.getItem(storeKey(index));
      if (saved) router.replace(`${index}?${saved}`, { scroll: false });
    } catch {
      // Storage is off: nothing to restore.
    }
    // Once, when the index opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const own = indexParams(index, params);
  own.delete(INDEX_AT);
  const readParams = new URLSearchParams(own);
  for (const name of [...GRID_PARAMS, ...spec.chips, "page"]) readParams.delete(name);
  const withParam = (name: string, value: string | null) => {
    const chips = { ...state.chips };
    if (value === null) delete chips[name];
    else chips[name] = value;
    return gridHref(index, own, { ...state, chips }, spec);
  };
  return {
    params,
    at,
    state,
    readParams,
    withParam,
    update: (next) => write({ ...latest.current, ...next }),
    navigate: (href) => write(gridStateOf(new URLSearchParams(href.includes("?") ? href.slice(href.indexOf("?") + 1) : ""), spec)),
    sortBy: (key) => {
      const sort = spec.sorts.find((one) => one.key === key);
      if (sort) write({ ...latest.current, sort: key, dir: nextGridDir(latest.current, sort) });
    },
    rowHref: (id) => recordFromIndexHref(`${index}/${id}`, index, gridParams(own, state, spec)),
    toggle: (name, label, on, tint) => ({ kind: "toggle", key: name, label, on, href: withParam(name, on ? null : "1"), tint }),
  };
}

/**
 * The rows the grid shows (HSA-548): those the search and the chips keep, in the sort. The search
 * follows the box a moment later, so typing stays quick on a long list. Null while the rows load.
 */
export function useShownRows<R>(rows: readonly R[] | null, state: GridState, spec: GridSpec<R>): R[] | null {
  const q = useDeferredValue(state.q);
  const folded = useMemo(() => (rows ? foldedNames(rows, spec) : null), [rows, spec]);
  return useMemo(() => (rows && folded ? shownGridRows(rows, { ...state, q }, spec, folded) : null), [rows, folded, state, q, spec]);
}

/** The Public chip of every index (param `notPublic`): every record, or only those the public may not see. */
export function publicChip(address: IndexAddress): FilterChip {
  return {
    kind: "choice",
    key: "notPublic",
    label: "Public",
    value: address.state.chips.notPublic ?? "",
    options: PUBLIC_OPTIONS.map((option) => ({ ...option, href: address.withParam("notPublic", option.value || null) })),
    tint: NOT_PUBLIC_TINT,
    clearHref: address.withParam("notPublic", null),
    dashed: true,
  };
}

/**
 * The "Recently changed" chip (HSA-548): the grid has no column for the last change, so this chip
 * sorts the grid by it, the latest first. On, it goes back to the grid's own sort.
 */
export function changedChip<R>(address: IndexAddress, index: string, spec: GridSpec<R>, on: boolean): FilterChip {
  const first = spec.sorts.find((one) => one.key === spec.defaultSort)!;
  const next: GridState = on ? { ...address.state, sort: first.key, dir: first.firstDir } : { ...address.state, sort: "changed", dir: "desc" };
  return { kind: "toggle", key: "changed", label: "Recently changed", on, href: gridHref(index, indexParams(index, address.params), next, spec), tint: CHANGED_TINT };
}

/** The tint of the Public chip in force, and of the "Recently changed" chip. */
const NOT_PUBLIC_TINT = "border-notpublic bg-notpublic-tint text-notpublic";
const CHANGED_TINT = "border-ink bg-paper text-ink shadow-lift";

/**
 * The band chip (param `group`): a dashed choice of the band groups; the group in force in its
 * band's tint, with ✕. `word` turns a group's name into the chip's words ("Played by Comfort").
 */
export function bandGroupChip(address: IndexAddress, value: BandGroup | undefined, label: string, anyLabel: string, word: (name: string) => string = (name) => name): FilterChip {
  return {
    kind: "choice",
    key: "group",
    label,
    value: value ?? "",
    options: [{ value: "", label: anyLabel, href: address.withParam("group", null) }, ...BAND_GROUPS.map((group) => ({ value: group, label: word(BAND_GROUP_LABELS[group]), href: address.withParam("group", group) }))],
    tint: value ? `${groupThemeClass(value)} border-band-border bg-band-bg text-band-ink` : "",
    clearHref: address.withParam("group", null),
    dashed: true,
  };
}
