import { z } from "zod";
import { WRITER_KINDS } from "@/lib/data/labels";
import { dirParam, searchParam } from "@/lib/lists/query";

/** How the song list sorts: by title (a leading article ignored), documented setlists, first or last documented show. */
export const SONG_SORTS = ["title", "plays", "first", "last"] as const;
export type SongSort = (typeof SONG_SORTS)[number];

/** Who wrote the song: a value of `WRITER_KINDS`, or "" for any. A bad value means any. */
const wroteParam = z.enum(WRITER_KINDS).or(z.literal("")).catch("");

/** The query string of the public song list. A bad value falls back to the default. */
export const songListParamsSchema = z.object({
  q: searchParam,
  sort: z.enum(SONG_SORTS).catch("plays"),
  dir: dirParam,
  wrote: wroteParam,
  /** The singer picked: a person's slug. */
  sang: searchParam,
  /** The band or person picked: "band:" or "person:" and the slug. */
  with: searchParam,
});

export type SongListQuery = z.infer<typeof songListParamsSchema>;
