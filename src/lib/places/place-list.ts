/**
 * The place list's rules (A4.1): its order and the address of the list. Pure: no database, no
 * React. The list is one table with no pages (HSA-443): the browser filters and sorts it
 * (`src/lib/lists/instant.ts`).
 */
import type { PublicPlaceList, PublicPlaceRow } from "@/lib/data/public/place-types";
import type { ListAddress } from "@/lib/lists/address";
import { compareNames } from "@/lib/order/names";
import type { PlaceListQuery } from "@/lib/validation/place-list";

/** The place list: `/places`, most shows first. A search or a picked name makes a view not indexed. */
export const PLACES_LIST: ListAddress<PlaceListQuery> = {
  path: "/places",
  defaults: { q: "", sort: "shows", dir: "", country: "", state: "", town: "", with: "" },
  filters: ["q", "country", "state", "town", "with"],
};

/** Most shows first, then by name (a leading article ignored: "The Fillmore" is under F). */
export function byShows<T extends { shows: number; name: string }>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => b.shows - a.shows || compareNames(a.name, b.name));
}

/**
 * The place list from its rows and the names of its pills: most shows first, with the header's
 * counts (HSA-489) of the rows listed, so a pick narrows them too. A town and a country count
 * once, however many venues they have.
 */
export function placeList(rows: PublicPlaceRow[], names: PublicPlaceList["names"]): PublicPlaceList {
  const towns = new Set(rows.flatMap((row) => (row.town ? [row.town.id] : [])));
  const countries = new Set(rows.map((row) => row.rootId));
  return { rows: byShows(rows), total: rows.length, names, totals: { venues: rows.length, towns: towns.size, countries: countries.size } };
}
