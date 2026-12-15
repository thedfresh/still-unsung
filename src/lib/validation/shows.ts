import { z } from "zod";
import { BAND_GROUPS } from "@/lib/band-group";
import type { ShowsFilter } from "@/lib/record-links";
import { idSchema } from "@/lib/ids";
import { GRID_SORT_SCHEMA } from "@/lib/lists/grid";
import { SHOW_STATUS_VALUES } from "@/lib/data/wording/review";

/**
 * How the show list sorts (HSA-502): in the show order, oldest first by default; newest first; or
 * the most recently changed show first.
 */
export const SHOW_SORTS = ["oldest", "newest", "recent"] as const;
export type ShowSort = (typeof SHOW_SORTS)[number];

/** The sort of the Shows index when the address names none. */
export const DEFAULT_SHOW_SORT: ShowSort = "oldest";

/**
 * The query string of the admin show list. The search, the sort and the chips are filtered and
 * sorted in the browser (HSA-548, `SHOW_GRID`); the server reads only the filters that a count of
 * shows links to (`showsServerFilterOf`).
 */
export const showListParamsSchema = z.object({
  q: z.string().trim().max(100).catch(""),
  ...GRID_SORT_SCHEMA,
  /** One band group: the band chips (HSA-502). An unknown value is ignored. */
  group: z.enum(BAND_GROUPS).optional().catch(undefined),
  /** One year: the year links (HSA-502). */
  year: z.coerce.number().int().min(1).max(9999).optional().catch(undefined),
  /** Filters that a count of shows links to (HSA-186). A bad ID is ignored. */
  place: idSchema.optional().catch(undefined),
  /** With `place`: only the shows attached to the place itself, not the places inside it. */
  direct: z.enum(["1"]).optional().catch(undefined),
  band: idSchema.optional().catch(undefined),
  work: idSchema.optional().catch(undefined),
  /** With `place`: only the shows that carry this name of the place (HSA-245). */
  placeName: idSchema.optional().catch(undefined),
  /** Only the shows the public may not see (HSA-404). */
  notPublic: z.enum(["1"]).optional().catch(undefined),
  /** Only the shows with this status (HSA-404). An unknown value is ignored. */
  status: z.enum(SHOW_STATUS_VALUES).optional().catch(undefined),
  /** Only the shows whose words are not all documented: the "Words not done" chip (HSA-530). */
  wordsNotDone: z.enum(["1"]).optional().catch(undefined),
  /** Only the shows with no citation on the show or its parts: the "No source" chip (HSA-530). */
  noSource: z.enum(["1"]).optional().catch(undefined),
  /** The change that deleted a show (HSA-393): the list says what went, with an Undo link. */
  deleted: idSchema.optional().catch(undefined),
});

export type ShowListParams = z.infer<typeof showListParamsSchema>;

/**
 * The filters of a parsed show-list address that the server reads: those a count of shows links to.
 * The list route and a show's previous and next links read the same; the chips are the grid's.
 */
export function showsServerFilterOf(query: ShowListParams): ShowsFilter {
  return { place: query.place, direct: query.direct === "1", band: query.band, work: query.work, placeName: query.placeName };
}

/** What the show editor's delete sends (HSA-393): the show, the version its review read, and the evidence. */
export const deleteShowInputSchema = z.object({
  showId: idSchema,
  rev: z.number().int().min(1),
  evidence: z.unknown(),
});

/** A record the new-show form picked (a positive ID), or the new one it makes (`NEW_RECORD_ID`, -1). */
const pickedSchema = z.object({ id: z.union([idSchema, z.literal(-1)]), label: z.string().trim().min(1).max(200) }).nullable();

/** What the new-show form sends (HSA-347): the date box, the place or the band, and the evidence. */
export const newShowInputSchema = z.object({
  date: z.string().max(100),
  dateAsWritten: z.string().max(500),
  dateCertainty: z.enum(["CONFIRMED", "PROBABLE", "POSSIBLE", "UNKNOWN"]),
  place: pickedSchema,
  band: pickedSchema,
  evidence: z.unknown(),
});
