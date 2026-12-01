import { z } from "zod";

/** How the place list sorts: by name (a leading article ignored), or by the number of shows. */
export const PLACE_SORTS = ["name", "shows"] as const;
export type PlaceSort = (typeof PLACE_SORTS)[number];

/** The query string of the public place list. A bad value falls back to the default. */
export const placeListParamsSchema = z.object({
  q: z.string().trim().max(100).catch(""),
  sort: z.enum(PLACE_SORTS).catch("name"),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});

export type PlaceListQuery = z.infer<typeof placeListParamsSchema>;

/** The place page's query string: only the page of its shows list. */
export const placePageParamsSchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});
