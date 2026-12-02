/**
 * The place list's rules (A4.1): sort and page, and the addresses of its views. Pure: no database,
 * no React. The search, the sort and the page live in the address, so every view is a plain link.
 */
import type { PublicPlaceList, PublicPlaceRow } from "@/lib/data/public/place-types";
import { compareNames } from "@/lib/order/names";
import type { PlaceListQuery } from "@/lib/validation/place-list";

/** A list longer than 200 rows is split into pages (CONVENTIONS section 8). */
export const PLACES_PER_PAGE = 100;

/** Sort the rows and cut one page. The name sort ignores a leading article ("The Fillmore" is under F). */
export function pagePlaceRows(rows: PublicPlaceRow[], query: Pick<PlaceListQuery, "sort" | "page">): PublicPlaceList {
  const sorted = [...rows].sort(
    query.sort === "shows" ? (a, b) => b.shows - a.shows || compareNames(a.name, b.name) : (a, b) => compareNames(a.name, b.name),
  );
  const pages = Math.max(1, Math.ceil(sorted.length / PLACES_PER_PAGE));
  const page = Math.min(query.page, pages);
  return { rows: sorted.slice((page - 1) * PLACES_PER_PAGE, page * PLACES_PER_PAGE), total: sorted.length, page, pages };
}

/** The address of a view of the place list. Default values stay out, so the plain list is `/places`. */
export function placeListHref(query: Partial<PlaceListQuery>): string {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.sort && query.sort !== "name") params.set("sort", query.sort);
  if (query.page && query.page > 1) params.set("page", String(query.page));
  const text = params.toString();
  return text ? `/places?${text}` : "/places";
}

/** True when the view has no search. Only it is indexed. */
export function isPlainPlaceList(query: PlaceListQuery): boolean {
  return query.q === "";
}
