import { z } from "zod";
import { idSchema } from "@/lib/ids";
import { SHOW_STATUS_VALUES } from "@/lib/data/wording/review";
import { CERTAINTY_CHOICES, CERTAINTY_UNKNOWN_REFUSED } from "@/lib/validation/content";

/** How the show list sorts: by date, newest or oldest first. */
export const SHOW_SORTS = ["newest", "oldest"] as const;
export type ShowSort = (typeof SHOW_SORTS)[number];

/** The query string of the admin show list: a short search text, a sort and a page number. */
export const showListParamsSchema = z.object({
  q: z.string().trim().max(100).catch(""),
  sort: z.enum(SHOW_SORTS).catch("newest"),
  page: z.coerce.number().int().min(1).max(100_000).catch(1),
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
  /** The change that deleted a show (HSA-393): the list says what went, with an Undo link. */
  deleted: idSchema.optional().catch(undefined),
});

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
  dateCertainty: z.enum(CERTAINTY_CHOICES, { error: CERTAINTY_UNKNOWN_REFUSED }),
  place: pickedSchema,
  band: pickedSchema,
  evidence: z.unknown(),
});
