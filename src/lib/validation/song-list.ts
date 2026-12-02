import { z } from "zod";

/** How the song list sorts: by title (a leading article ignored), most played, first or last played. */
export const SONG_SORTS = ["title", "plays", "first", "last"] as const;
export type SongSort = (typeof SONG_SORTS)[number];

/** Which songs the list shows: all, only those played, or only those never played. */
export const SONG_PLAYED = ["all", "played", "never"] as const;
export type SongPlayed = (typeof SONG_PLAYED)[number];

/** The query string of the public song list. A bad value falls back to the default. */
export const songListParamsSchema = z.object({
  q: z.string().trim().max(100).catch(""),
  sort: z.enum(SONG_SORTS).catch("title"),
  played: z.enum(SONG_PLAYED).catch("all"),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});

export type SongListQuery = z.infer<typeof songListParamsSchema>;

/**
 * The song page's query string: the page of the performances list, and `fragments=1` for the
 * checkbox "Include fragments, quotes and teases". Any other value means unticked.
 */
export const songPageParamsSchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
  fragments: z
    .string()
    .optional()
    .catch(undefined)
    .transform((value) => value === "1"),
});

/** The first value of a query parameter that may be given more than once. */
function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Parse a page's `searchParams` with a schema, taking the first value of each key. */
export function parseQuery<T extends z.ZodType>(schema: T, params: Record<string, string | string[] | undefined>): z.infer<T> {
  return schema.parse(Object.fromEntries(Object.entries(params).map(([key, value]) => [key, first(value)])));
}
