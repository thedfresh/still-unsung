import { z } from "zod";
import { pageParam, parseQuery, searchParam, type SearchParams } from "@/lib/lists/query";

/** The band chip for every band that is not one of Hunter's own: the shows he sat in with. */
export const SAT_IN_CHIP = "sat-in";

const text = searchParam;

/**
 * The query string of the public show list (A2.1 to A2.7, HSA-251). A bad value falls back to the
 * default. `band` may be given more than once (several chips); it is read apart, by `parseShowListQuery`.
 */
export const showListParamsSchema = z.object({
  /** A year, month, date or range, as in the period addresses: "1978", "1978-05", "1978--1980". */
  date: z.string().trim().max(30).regex(/^[0-9-]+$/).catch(""),
  /** A month and day of any year, "05-13": the shows on this day. */
  on: z.string().trim().regex(/^\d{2}-\d{2}$/).catch(""),
  /** Part of a place name: a venue, a town, a region or a country. */
  place: text,
  /** Part of a band's or a person's name. */
  who: text,
  /** Part of a song's title or one of its other names. */
  song: text,
  /** "1": also list the shows that do not count (canceled, spurious, a studio date). */
  all: z.string().catch("").transform((value) => value === "1"),
  page: pageParam,
});

export type ShowListQuery = z.infer<typeof showListParamsSchema> & {
  /** Band slugs, and `sat-in` for the bands he sat in with. */
  band: string[];
};

const SLUG = /^[a-z0-9][a-z0-9-]{0,99}$/;

/** Parse the show list's `searchParams`. Unknown band values drop out; at most 30 are kept. */
export function parseShowListQuery(params: SearchParams): ShowListQuery {
  const raw = params.band;
  const values = Array.isArray(raw) ? raw : raw === undefined ? [] : [raw];
  const band = [...new Set(values.map((value) => value.trim()).filter((value) => SLUG.test(value)))].slice(0, 30);
  return { ...parseQuery(showListParamsSchema, params), band };
}
