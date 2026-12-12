/**
 * The place list's rules (A4.1): its order and the address of the list. Pure: no database, no
 * React. The list is one table with no pages (HSA-443): the browser filters and sorts it
 * (`src/lib/lists/instant.ts`).
 */
import type { PublicPlaceList, PublicPlaceRow } from "@/lib/data/public/place-types";
import type { ListAddress } from "@/lib/lists/address";
import { compareNames } from "@/lib/order/names";
import type { PlaceListQuery } from "@/lib/validation/place-list";

/** The place list: `/places`, most shows first. Only a search makes a view not indexed. */
export const PLACES_LIST: ListAddress<PlaceListQuery> = {
  path: "/places",
  defaults: { q: "", sort: "shows", dir: "" },
  filters: ["q"],
};

/** Every venue, most shows first, then by name (a leading article ignored: "The Fillmore" is under F). */
export function placesByShows(rows: PublicPlaceRow[]): PublicPlaceList {
  return { rows: [...rows].sort((a, b) => b.shows - a.shows || compareNames(a.name, b.name)), total: rows.length };
}
