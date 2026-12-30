import { z } from "zod";
import { dirParam, searchParam } from "@/lib/lists/query";

/** How the place list sorts: by name (a leading article ignored), by town, by the number of shows, by the first or last show. */
export const PLACE_SORTS = ["name", "town", "shows", "first", "last"] as const;
export type PlaceSort = (typeof PLACE_SORTS)[number];

/** The query string of the public place list. A bad value falls back to the default; a pick that is not a name of the list is no filter. */
export const placeListParamsSchema = z.object({
  q: searchParam,
  sort: z.enum(PLACE_SORTS).catch("shows"),
  dir: dirParam,
  /** The country, state or region, and town picked: a place's slug. */
  country: searchParam,
  state: searchParam,
  town: searchParam,
  /** The band or person picked: "band:" or "person:" and the slug. */
  with: searchParam,
});

export type PlaceListQuery = z.infer<typeof placeListParamsSchema>;
