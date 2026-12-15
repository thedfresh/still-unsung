/**
 * The rules of an admin index grid (HSA-548): the whole index in one grid, filtered and sorted in
 * the browser. The server sends every row with what the chips and the sort read; the browser only
 * hides and reorders rows. The address keeps the state (`q`, `sort`, `dir` and the chips), so Back
 * from a record opens the grid as it was. A record's previous and next links (`indexSteps`) read
 * the same rules on the server, so they step through the rows in the order the grid shows.
 * Pure: no database, no React.
 */
import { z } from "zod";
import { foldName, holdsFolded } from "@/lib/fold-name";
import { compareNames } from "@/lib/order/names";
import { SEARCH_MAX, type SortDir } from "./instant";

/** A sort of the grid: a column, or another order (the last change first). */
export interface GridSort<R> {
  key: string;
  /** The direction of the first tap. */
  firstDir: SortDir;
  /** A number sorts by value, a text by the one name sort. Null or "" sorts last in both directions. */
  value: (row: R) => number | string | null;
}

/** How one index filters and sorts its rows. */
export interface GridSpec<R> {
  sorts: readonly GridSort<R>[];
  /** The sort the address leaves out, in its first direction. */
  defaultSort: string;
  /** The order of two rows that the sort ties on: the index's own order. */
  tie: (a: R, b: R) => number;
  /** The address params of the chips that the browser filters by. */
  chips: readonly string[];
  /** True when the row passes every chip in force. */
  keep: (row: R, chips: Readonly<Record<string, string>>) => boolean;
  /** The names the search box matches, as shown: folded once (the search module's name rule). */
  names: (row: R) => readonly string[];
  /** Another match for a search text, such as a show's date. Null: the names decide. */
  match?: (row: R, q: string) => boolean | null;
  /** The sorts of old addresses ("newest"), so an old link still opens in its order. */
  legacySorts?: Readonly<Record<string, { sort: string; dir: SortDir }>>;
}

/** The state of a grid: the search, the sort and its direction, and the chips in force. */
export interface GridState {
  q: string;
  sort: string;
  dir: SortDir;
  chips: Readonly<Record<string, string>>;
}

/** The params of a grid's state in the address. */
export const GRID_PARAMS = ["q", "sort", "dir"] as const;

/**
 * The sort of a grid in an address's schema: a column ("date", "name") or an old address's sort
 * ("newest"), which `gridStateOf` reads; and its direction, else the sort's first direction.
 */
export const GRID_SORT_SCHEMA = {
  sort: z.string().trim().max(20).catch(""),
  dir: z.enum(["asc", "desc"]).optional().catch(undefined),
};

/** The state an address names. An unknown sort is the default; a missing direction is the sort's first. */
export function gridStateOf<R>(params: URLSearchParams, spec: GridSpec<R>): GridState {
  const asked = params.get("sort") ?? "";
  const legacy = spec.legacySorts?.[asked];
  const sort = spec.sorts.find((one) => one.key === (legacy?.sort ?? asked)) ?? spec.sorts.find((one) => one.key === spec.defaultSort)!;
  const dir = params.get("dir");
  const chips = Object.fromEntries(spec.chips.flatMap((name) => (params.get(name) ? [[name, params.get(name)!]] : [])));
  return { q: (params.get("q") ?? "").slice(0, SEARCH_MAX), sort: sort.key, dir: dir === "asc" || dir === "desc" ? dir : (legacy?.dir ?? sort.firstDir), chips };
}

/** The direction after a tap on a sort: the other way when it is the sort in force, else its first direction. */
export function nextGridDir<R>(state: Pick<GridState, "sort" | "dir">, sort: GridSort<R>): SortDir {
  if (state.sort === sort.key) return state.dir === "asc" ? "desc" : "asc";
  return sort.firstDir;
}

/**
 * The address params of a state, on top of the other params of `search` (a server filter such as
 * `place`). A default value stays out, so the plain grid is its path. No page and no `at`.
 */
export function gridParams<R>(search: string | URLSearchParams, state: GridState, spec: GridSpec<R>): URLSearchParams {
  const params = new URLSearchParams(search);
  for (const name of [...GRID_PARAMS, ...spec.chips, "page", "at"]) params.delete(name);
  if (state.q.trim() !== "") params.set("q", state.q.trim());
  const first = spec.sorts.find((one) => one.key === state.sort)?.firstDir ?? "asc";
  if (state.sort !== spec.defaultSort) params.set("sort", state.sort);
  if (state.dir !== first) params.set("dir", state.dir);
  for (const name of spec.chips) if (state.chips[name]) params.set(name, state.chips[name]);
  return params;
}

/** The address of a state at `path`. */
export function gridHref<R>(path: string, search: string | URLSearchParams, state: GridState, spec: GridSpec<R>): string {
  const text = gridParams(search, state, spec).toString();
  return text ? `${path}?${text}` : path;
}

/** Compare two sort values: missing last in both directions, then by the direction. */
function compareValues(a: number | string | null, b: number | string | null, dir: SortDir): number {
  const aMissing = a === null || a === "";
  const bMissing = b === null || b === "";
  if (aMissing || bMissing) return Number(aMissing) - Number(bMissing);
  const order = typeof a === "number" && typeof b === "number" ? a - b : compareNames(String(a), String(b));
  return dir === "asc" ? order : -order;
}

/** The folded names of each row, for the search: fold once, match on every key typed. */
export function foldedNames<R>(rows: readonly R[], spec: Pick<GridSpec<R>, "names">): Map<R, string[]> {
  return new Map(rows.map((row) => [row, spec.names(row).map(foldName)]));
}

/** True when the row holds the search text: its own match (a date), else one of its names (`holdsFolded`). */
export function holdsGridSearch<R>(row: R, q: string, spec: Pick<GridSpec<R>, "match" | "names">, folded?: readonly string[]): boolean {
  if (q.trim() === "") return true;
  const own = spec.match?.(row, q.trim()) ?? null;
  if (own !== null) return own;
  return holdsFolded(folded ?? spec.names(row).map(foldName), q);
}

/** The rows the grid shows, in its order: those the search and every chip keep, sorted, ties in the index's order. */
export function shownGridRows<R>(rows: readonly R[], state: GridState, spec: GridSpec<R>, folded?: ReadonlyMap<R, readonly string[]>): R[] {
  const sort = spec.sorts.find((one) => one.key === state.sort) ?? spec.sorts.find((one) => one.key === spec.defaultSort)!;
  const kept = rows.filter((row) => spec.keep(row, state.chips) && holdsGridSearch(row, state.q, spec, folded?.get(row)));
  const values = new Map(kept.map((row) => [row, sort.value(row)]));
  return kept.sort((a, b) => compareValues(values.get(a)!, values.get(b)!, state.dir) || spec.tie(a, b));
}
