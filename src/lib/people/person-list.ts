/**
 * The people list's rules (A5.3): sort and page, and the addresses of its views. Pure: no database,
 * no React. The search, the sort and the page live in the address, so every view is a plain link.
 */
import type { PublicPersonList, PublicPersonRow } from "@/lib/data/public/band-types";
import { compareNames } from "@/lib/order/names";
import type { PersonListQuery } from "@/lib/validation/people-list";

/** A list longer than 200 rows is split into pages (CONVENTIONS section 8). */
export const PEOPLE_PER_PAGE = 100;

/** A row with the sort key of its name: the last name first, so "Garcia, Jerry" is under G. */
export type SortablePerson = PublicPersonRow & { sortName: string };

/** The key a name sorts by: the last name and then the first name, or the whole name when it has no parts. */
export function personSortName(name: string, firstName: string | null, lastName: string | null): string {
  return lastName ? `${lastName} ${firstName ?? ""}`.trim() : name;
}

/** Sort the rows and cut one page. */
export function pagePersonRows(rows: SortablePerson[], query: Pick<PersonListQuery, "sort" | "page">): PublicPersonList {
  const byName = (a: SortablePerson, b: SortablePerson) => compareNames(a.sortName, b.sortName);
  const sorted = [...rows].sort(query.sort === "shows" ? (a, b) => b.shows - a.shows || byName(a, b) : byName);
  const pages = Math.max(1, Math.ceil(sorted.length / PEOPLE_PER_PAGE));
  const page = Math.min(query.page, pages);
  const shown = sorted.slice((page - 1) * PEOPLE_PER_PAGE, page * PEOPLE_PER_PAGE).map(
    (row): PublicPersonRow => ({ id: row.id, slug: row.slug, name: row.name, instruments: row.instruments, bands: row.bands, shows: row.shows }),
  );
  return { rows: shown, total: sorted.length, page, pages };
}

/** The address of a view of the people list. Default values stay out, so the plain list is `/people`. */
export function personListHref(query: Partial<PersonListQuery>): string {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.sort && query.sort !== "name") params.set("sort", query.sort);
  if (query.who && query.who !== "musicians") params.set("who", query.who);
  if (query.page && query.page > 1) params.set("page", String(query.page));
  const text = params.toString();
  return text ? `/people?${text}` : "/people";
}

/** True when the view has no search. Only it is indexed. */
export function isPlainPersonList(query: PersonListQuery): boolean {
  return query.q === "";
}
