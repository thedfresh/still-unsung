import { z } from "zod";
import { pageParam, searchParam } from "@/lib/lists/query";

/** How the song list sorts: by title (a leading article ignored), most played, first or last played. */
export const SONG_SORTS = ["title", "plays", "first", "last"] as const;
export type SongSort = (typeof SONG_SORTS)[number];

/** Which songs the list shows: all, only those played, or only those never played. */
export const SONG_PLAYED = ["all", "played", "never"] as const;
export type SongPlayed = (typeof SONG_PLAYED)[number];

/** The query string of the public song list. A bad value falls back to the default. */
export const songListParamsSchema = z.object({
  q: searchParam,
  sort: z.enum(SONG_SORTS).catch("title"),
  played: z.enum(SONG_PLAYED).catch("all"),
  page: pageParam,
});

export type SongListQuery = z.infer<typeof songListParamsSchema>;
