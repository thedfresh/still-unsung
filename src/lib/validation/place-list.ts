import { z } from "zod";
import { dirParam, searchParam } from "@/lib/lists/query";

/** How the place list sorts: by name (a leading article ignored), by town, or by the number of shows. */
export const PLACE_SORTS = ["name", "town", "shows", "first", "last"] as const;
export type PlaceSort = (typeof PLACE_SORTS)[number];

/** The query string of the public place list. A bad value falls back to the default. */
export const placeListParamsSchema = z.object({
  q: searchParam,
  sort: z.enum(PLACE_SORTS).catch("shows"),
  dir: dirParam,
});

export type PlaceListQuery = z.infer<typeof placeListParamsSchema>;
