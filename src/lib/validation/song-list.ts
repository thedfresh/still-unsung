import { z } from "zod";
import { WRITER_KINDS } from "@/lib/data/labels";
import { dirParam, pageParam, searchParam } from "@/lib/lists/query";
import { PERFORMANCE_DIRECTIONS, PERFORMANCE_SORTS } from "@/lib/works/performance-order";

/** How the song list sorts: by title (a leading article ignored), documented setlists, gap, first or last documented show. */
export const SONG_SORTS = ["title", "plays", "gap", "first", "last"] as const;
export type SongSort = (typeof SONG_SORTS)[number];

/** Who wrote the song: a value of `WRITER_KINDS`, or "" for any. A bad value means any. */
const wroteParam = z.enum(WRITER_KINDS).or(z.literal("")).catch("");

/** The query string of the public song list. A bad value falls back to the default. */
export const songListParamsSchema = z.object({
  q: searchParam,
  sort: z.enum(SONG_SORTS).catch("title"),
  dir: dirParam,
  wrote: wroteParam,
  sang: searchParam,
  with: searchParam,
});

export type SongListQuery = z.infer<typeof songListParamsSchema>;

/** The query string of a song page: the page of plays, the sort column and its direction. */
export const songPageParamsSchema = z.object({
  page: pageParam,
  sort: z.enum(PERFORMANCE_SORTS).catch("date"),
  dir: z.enum(PERFORMANCE_DIRECTIONS).catch("asc"),
});

export type SongPageQuery = z.infer<typeof songPageParamsSchema>;
