import { z } from "zod";
import { WRITER_KINDS } from "@/lib/data/labels/work-title";
import { dirParam, searchParam } from "@/lib/lists/query";

/** How the song list sorts: by title (a leading article ignored), the writers, documented setlists, first or last documented show. */
export const SONG_SORTS = ["title", "wrote", "plays", "first", "last"] as const;
export type SongSort = (typeof SONG_SORTS)[number];

/** The query string of the public song list. A bad value falls back to the default. */
export const songListParamsSchema = z.object({
  q: searchParam,
  sort: z.enum(SONG_SORTS).catch("plays"),
  dir: dirParam,
  /** The writer picked: a person's key, or "traditional". A value that is not a name of the list is no filter. */
  wrote: searchParam,
  /** Who wrote it, as a group (`writerKind`). A writer picked in `wrote` wins over it. */
  group: z.enum(WRITER_KINDS).or(z.literal("")).catch(""),
  /** The singer picked: a person's slug. */
  sang: searchParam,
  /** The band or person picked: "band:" or "person:" and the slug. */
  with: searchParam,
});

export type SongListQuery = z.infer<typeof songListParamsSchema>;
