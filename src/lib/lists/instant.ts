/**
 * The rules of an instant list (HSA-443): a whole list in one table, filtered and sorted in the
 * browser as you type. The server sends every row with its sort values worked out; the browser only
 * hides and reorders rows, so it never counts. The address keeps the state (`q`, `sort`, `dir`
 * and a tab). Pure: no database, no React.
 */
import { foldName, holdsFolded } from "@/lib/fold-name";

/** A piece of a cell: text, a link when it has `href`, and words only a screen reader hears. */
export interface InstantCellPart {
  text: string;
  href?: string;
  sr?: string;
  /** The doubt of the fact in words ("possible"): the cell shows a "?" mark after the piece. */
  doubt?: string;
  /** A small pill after the piece, such as how a song was heard ("fragment"; HSA-581). */
  pill?: string;
}

/** A cell: plain text or a number, or pieces joined by ", " (a town and its region). */
export type InstantCell = string | number | InstantCellPart[];

/**
 * A piece of a row's second line under 640 px: a date or a town (`text`, a link with `href`), or a
 * separator ("–", "·"). `lead` is words only a screen reader hears before the piece, so a date says
 * what it is ("First documented").
 */
export interface InstantPhonePart extends InstantCellPart {
  lead?: string;
  /** The piece only separates the others: it is hidden from a screen reader. */
  sep?: boolean;
}

/**
 * A row's phone layout (under 640 px): the count's unit for a screen reader ("setlists"), and the
 * second line. From 640 px the columns show and this is not drawn.
 */
export interface InstantPhone {
  unit: string;
  line: InstantPhonePart[];
}

/**
 * The second line of a row on a phone, from the first and last show: both dates joined by "–", or
 * one date when the two are the same show or only one exists. `lead` says what a lone date is.
 */
export function phoneDates(first: InstantCellPart | undefined, last: InstantCellPart | undefined, sameShow: boolean, leads: { first: string; last: string; only: string }): InstantPhonePart[] {
  if (!first || !last) {
    const one = first ?? last;
    return one ? [{ ...one, lead: leads.only }] : [];
  }
  if (sameShow) return [{ ...first, lead: leads.only }];
  return [{ ...first, lead: leads.first }, { text: " – ", sep: true }, { ...last, lead: leads.last }];
}

/** A row: what it shows, what it sorts by, and the names the search box matches. */
export interface InstantRow {
  key: string;
  cells: Record<string, InstantCell>;
  /** The value of each sortable column. Null sorts last in both directions. */
  values: Record<string, number | null>;
  /** The names the search matches, as shown (folded in the browser). Only public names. */
  names: string[];
  /** The row's tab, such as who wrote a song. A row with no tab shows only under "All". */
  tab?: string | null;
  /** The group the row belongs to (`InstantGroup.key`), such as a venue's country. */
  group?: string | null;
  /** The row is listed but not counted: a search finds it, the count beside the box leaves it out. */
  uncounted?: boolean;
  /** Draw the row in the muted grey, links too: a song only heard, never played (HSA-581). */
  muted?: boolean;
  /** The row's phone layout, for a list whose columns have a `phone` role. */
  phone?: InstantPhone;
}

/**
 * The count beside an instant list's box: the rows that count, and those of them that show. When
 * only uncounted rows show (a search that finds a song heard only as a fragment), the count is of
 * those rows, so it never says that nothing matches above rows that do. A list with no row that
 * counts (a singer heard only in fragments) counts all its rows.
 */
export function countedShown(rows: readonly InstantRow[], shown: ReadonlySet<string>): { shown: number; total: number } {
  const some = rows.filter((row) => !row.uncounted);
  const counted = some.length > 0 ? some : rows;
  const count = counted.filter((row) => shown.has(row.key)).length;
  if (count > 0) return { shown: count, total: counted.length };
  const uncounted = rows.filter((row) => shown.has(row.key)).length;
  return { shown: uncounted, total: uncounted || counted.length };
}

/**
 * A group of rows listed above the table, such as the countries of the place list (HSA-489). It
 * shows while one of its rows shows, and sorts by the table's column, by its own values.
 */
export interface InstantGroup {
  key: string;
  cell: InstantCell;
  /** A word after the cell, such as its count of shows ("820 shows"), worked out on the server. */
  note: string;
  values: Record<string, number | null>;
}

export type SortDir = "asc" | "desc";

/** A column of an instant list. A sortable column has the direction of its first tap. */
export interface InstantColumn {
  key: string;
  label: string;
  align?: "start" | "end";
  className?: string;
  firstDir?: SortDir;
  /** Under 640 px (a list with a phone layout): "name" is the first line's left, "count" its right, "hidden" is drawn in the second line instead. */
  phone?: "name" | "count" | "line" | "hidden";
}

/** A tab above the table: its value in the address ("" for All) and its label. */
export interface InstantTab {
  value: string;
  label: string;
}

/** The state of an instant list: the search, the sort column and its direction, and the tab. */
export interface InstantState {
  q: string;
  sort: string;
  dir: SortDir;
  tab: string;
}

/** The column every list ties on, and the one a name sort uses: the rank of the name (article ignored). */
export const NAME_KEY = "name";

/** What the search box matches in a row: its names, folded once (the search module's name rule). */
export function searchKey(names: readonly string[]): string[] {
  return names.map(foldName);
}

/** True when one of the row's folded names holds the search text, by the same rule as the server's search (`holdsFolded`). */
export function holdsSearch(key: readonly string[], q: string): boolean {
  return holdsFolded(key, q);
}

/** True when the row is in the tab. "" is All. */
export function inTab(row: Pick<InstantRow, "tab">, tab: string): boolean {
  return tab === "" || row.tab === tab;
}

/** Compare two sort values: null last in both directions, then by the direction. */
function compareValues(a: number | null | undefined, b: number | null | undefined, dir: SortDir): number {
  const aMissing = a === null || a === undefined;
  const bMissing = b === null || b === undefined;
  if (aMissing || bMissing) return Number(aMissing) - Number(bMissing);
  return dir === "asc" ? a - b : b - a;
}

/**
 * The rows in the order of the column and direction. Ties go by the `tie` column, up, in both
 * directions: by name on a list, by the table's own order (a date, the order played) on a record page.
 */
export function sortRows<T extends Pick<InstantRow, "values">>(rows: readonly T[], sort: string, dir: SortDir, tie: string = NAME_KEY): T[] {
  return [...rows].sort((a, b) => compareValues(a.values[sort], b.values[sort], dir) || compareValues(a.values[tie], b.values[tie], "asc"));
}

/** What a column sorts by in one row: a number, a text (ranked in the name order), or null (empty: last). */
export type SortValue = number | string | null;

/**
 * The sort values of rows, for every column at once: a number stays as it is; a text becomes its
 * rank in the name order (`compare`), so the browser only compares numbers; an empty text is null
 * and sorts last. The values come in the order of `rows`.
 */
export function sortValues<T>(rows: readonly T[], columns: Record<string, (row: T, index: number) => SortValue>, compare: (a: string, b: string) => number): Record<string, number | null>[] {
  const out = rows.map((): Record<string, number | null> => ({}));
  for (const [key, valueOf] of Object.entries(columns)) {
    const raw = rows.map((row, i) => valueOf(row, i));
    const texts = raw.flatMap((value, i) => (typeof value === "string" && value.trim() !== "" ? [{ i, text: value.trim() }] : []));
    const ranks = nameRanks(texts, (one) => one.text, compare);
    raw.forEach((value, i) => {
      out[i][key] = typeof value === "number" ? value : null;
    });
    for (const one of texts) out[one.i][key] = ranks.get(one) ?? null;
  }
  return out;
}

/** The groups that have a row in view, in the order of the table's column and direction. */
export function shownGroups<G extends Pick<InstantGroup, "key" | "values">>(groups: readonly G[], rows: readonly Pick<InstantRow, "key" | "group">[], shown: ReadonlySet<string>, sort: string, dir: SortDir): G[] {
  const live = new Set(rows.flatMap((row) => (row.group && shown.has(row.key) ? [row.group] : [])));
  return sortRows(groups.filter((group) => live.has(group.key)), sort, dir);
}

/** The direction after a tap on a column heading: the other way when it is the column sorted now, else its first direction. */
export function nextDir(state: Pick<InstantState, "sort" | "dir">, column: Pick<InstantColumn, "key" | "firstDir">): SortDir {
  if (state.sort === column.key) return state.dir === "asc" ? "desc" : "asc";
  return column.firstDir ?? "asc";
}

/** The ranks of names in the name order: what a name column sorts by. Equal names share a rank. */
export function nameRanks<T>(rows: readonly T[], name: (row: T) => string, compare: (a: string, b: string) => number): Map<T, number> {
  const sorted = [...rows].sort((a, b) => compare(name(a), name(b)));
  const ranks = new Map<T, number>();
  let rank = 0;
  sorted.forEach((row, i) => {
    if (i > 0 && compare(name(sorted[i - 1]), name(row)) !== 0) rank = i;
    ranks.set(row, rank);
  });
  return ranks;
}

/**
 * The state an address names: a sort that is not a sortable column falls back to the default, and a
 * missing direction is the column's first direction.
 */
/** The most characters the search box takes (its `maxLength`). */
export const SEARCH_MAX = 100;

export function stateOf(query: { q: string; sort: string; dir: SortDir | ""; tab: string }, columns: readonly InstantColumn[], defaultSort: string, tabs?: readonly string[]): InstantState {
  const column = columns.find((one) => one.firstDir && one.key === query.sort) ?? columns.find((one) => one.key === defaultSort);
  const sort = column?.key ?? defaultSort;
  // An unknown tab (an old link, a hand edit) is All, never an empty list; the search box takes 100 characters.
  return { q: query.q.slice(0, SEARCH_MAX), sort, dir: query.dir || column?.firstDir || "asc", tab: !tabs || tabs.includes(query.tab) ? query.tab : "" };
}

/**
 * The address of a state, keeping every other parameter of `search` (a server filter). A default
 * value stays out, so the plain list is its path. `tabParam` names the tab's parameter.
 */
export function instantHref(path: string, search: string, state: InstantState, defaults: Pick<InstantState, "sort" | "dir">, tabParam: string): string {
  const params = new URLSearchParams(search);
  const set = (key: string, value: string, fallback: string) => {
    if (value === fallback || value === "") params.delete(key);
    else params.set(key, value);
  };
  set("q", state.q.trim(), "");
  setSort(params, state, defaults);
  set(tabParam, state.tab, "");
  const text = params.toString();
  return text ? `${path}?${text}` : path;
}

/**
 * Write a sort to the address's parameters. The plain sort in its plain direction needs no
 * parameter; any other sort names its direction. An old `page` goes: the table holds every row.
 */
function setSort(params: URLSearchParams, state: Pick<InstantState, "sort" | "dir">, defaults: Pick<InstantState, "sort" | "dir">): void {
  // Always "sort" then "dir", wherever the address had them: one sort, one address.
  params.delete("sort");
  params.delete("dir");
  params.delete("page");
  if (state.sort !== defaults.sort) params.set("sort", state.sort);
  if (state.sort !== defaults.sort || state.dir !== defaults.dir) params.set("dir", state.dir);
}

/** The address of a sorted table on a record page (HSA-557): its other parameters and its anchor stay. */
export function sortHref(path: string, search: string, hash: string, state: Pick<InstantState, "sort" | "dir">, defaults: Pick<InstantState, "sort" | "dir">): string {
  const params = new URLSearchParams(search);
  setSort(params, state, defaults);
  const text = params.toString();
  return `${path}${text ? `?${text}` : ""}${hash}`;
}

/** The parameters a table's no-script sort form carries on: every one but the sort and an old page. */
export function keptParams(search: string): [string, string][] {
  return [...new URLSearchParams(search).entries()].filter(([key]) => key !== "sort" && key !== "dir" && key !== "page");
}
