/**
 * The people list's rules (A5.3): sort and page, and the address of the list. Pure: no database,
 * no React. Paging and the addresses of the views come from the list kit (`src/lib/lists/`).
 */
import type { PublicPersonList, PublicPersonRow } from "@/lib/data/public/band-types";
import type { ListAddress } from "@/lib/lists/address";
import { cutPage } from "@/lib/lists/pages";
import { compareNames } from "@/lib/order/names";
import type { PersonListQuery } from "@/lib/validation/people-list";

/** A list longer than 200 rows is split into pages (CONVENTIONS section 8). */
export const PEOPLE_PER_PAGE = 100;

/** The people list: `/people`, sorted by name, musicians only. Only a search makes a view not indexed. */
export const PEOPLE_LIST: ListAddress<PersonListQuery> = {
  path: "/people",
  defaults: { q: "", sort: "name", who: "musicians", page: 1 },
  filters: ["q"],
};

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
  const cut = cutPage(sorted, query.page, PEOPLE_PER_PAGE);
  const shown = cut.rows.map(
    (row): PublicPersonRow => ({ id: row.id, slug: row.slug, name: row.name, instruments: row.instruments, bands: row.bands, shows: row.shows }),
  );
  return { ...cut, rows: shown };
}
