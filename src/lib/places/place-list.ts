/**
 * The place list's rules (A4.1): sort and page, and the address of the list. Pure: no database,
 * no React. Paging and the addresses of the views come from the list kit (`src/lib/lists/`).
 */
import type { PublicPlaceList, PublicPlaceRow } from "@/lib/data/public/place-types";
import type { ListAddress } from "@/lib/lists/address";
import { cutPage } from "@/lib/lists/pages";
import { compareNames } from "@/lib/order/names";
import type { PlaceListQuery } from "@/lib/validation/place-list";

/** A list longer than 200 rows is split into pages (CONVENTIONS section 8). */
export const PLACES_PER_PAGE = 100;

/** The place list: `/places`, sorted by name. Only a search makes a view not indexed. */
export const PLACES_LIST: ListAddress<PlaceListQuery> = {
  path: "/places",
  defaults: { q: "", sort: "name", page: 1 },
  filters: ["q"],
};

/** Sort the rows and cut one page. The name sort ignores a leading article ("The Fillmore" is under F). */
export function pagePlaceRows(rows: PublicPlaceRow[], query: Pick<PlaceListQuery, "sort" | "page">): PublicPlaceList {
  const sorted = [...rows].sort(
    query.sort === "shows" ? (a, b) => b.shows - a.shows || compareNames(a.name, b.name) : (a, b) => compareNames(a.name, b.name),
  );
  return cutPage(sorted, query.page, PLACES_PER_PAGE);
}
