import { z } from "zod";
import { pageParam, searchParam } from "@/lib/lists/query";

/** How the people list sorts: by name (last name first), or by the number of shows played. */
export const PERSON_SORTS = ["name", "shows"] as const;
export type PersonSort = (typeof PERSON_SORTS)[number];

/** Who the people list shows: musicians (a lineup entry or an instrument), or every public person. */
export const PERSON_GROUPS = ["musicians", "all"] as const;
export type PersonGroup = (typeof PERSON_GROUPS)[number];

/** The query string of the public people list. A bad value falls back to the default. */
export const personListParamsSchema = z.object({
  q: searchParam,
  sort: z.enum(PERSON_SORTS).catch("name"),
  who: z.enum(PERSON_GROUPS).catch("musicians"),
  page: pageParam,
});

export type PersonListQuery = z.infer<typeof personListParamsSchema>;
