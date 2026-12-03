/**
 * The addresses of a list's views (architecture 4.0, "Page state in the address"). The search,
 * the filters, the sort and the page live in the address, so every view is a plain link and
 * works with no JavaScript. Pure: no database, no React.
 */

/** A value in a list's query: text, a page number, a switch or several values (band chips). */
type QueryValue = string | number | boolean | readonly string[];

/** A list's query: each key a parameter of the address. */
export type ListQuery = Record<string, QueryValue>;

/** One public list: its path, its default view, and the keys that filter it. */
export interface ListAddress<Q extends ListQuery> {
  path: string;
  /** The plain view. The order of its keys is the order of the parameters in an address. */
  defaults: Q;
  /** The keys that narrow the list. A view with any of them set is not indexed. */
  filters: readonly (keyof Q)[];
}

function isDefault(value: QueryValue | undefined, fallback: QueryValue): boolean {
  if (value === undefined || value === "") return true;
  if (Array.isArray(value)) return value.length === 0;
  return value === fallback;
}

/** The address of a view of a list. A default value stays out, so the plain list is its path. */
export function listHref<Q extends ListQuery>(list: ListAddress<Q>, query: Partial<Q>): string {
  const params = new URLSearchParams();
  for (const key of Object.keys(list.defaults)) {
    const value = query[key];
    if (isDefault(value, list.defaults[key])) continue;
    if (Array.isArray(value)) for (const one of value) params.append(key, one);
    else params.set(key, value === true ? "1" : String(value));
  }
  const text = params.toString();
  return text ? `${list.path}?${text}` : list.path;
}

/** True when the view has no search and no filter. Only that view (any page) is indexed. */
export function isPlainList<Q extends ListQuery>(list: ListAddress<Q>, query: Q): boolean {
  return list.filters.every((key) => isDefault(query[key], list.defaults[key]));
}

/** The address of one page of a list on a page of its own, at the list's section when it has one. */
export function pagedHref(path: string, page: number, section?: string): string {
  const anchor = section ? `#${section}` : "";
  return page > 1 ? `${path}?page=${page}${anchor}` : `${path}${anchor}`;
}
