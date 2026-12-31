/**
 * The song list's rules: its order and the address of the list. Pure: no database, no React. The
 * list is one table with no pages (HSA-443): the browser filters and sorts it (`src/lib/lists/instant.ts`).
 */
import type { PublicSongList, PublicSongRow, SongListGroups, SongListNames } from "@/lib/data/public/work-types";
import type { ListAddress } from "@/lib/lists/address";
import { compareNames } from "@/lib/order/names";
import type { SongListQuery } from "@/lib/validation/song-list";

/** The song list: `/songs`, sorted by documented setlists, most first (user, 2026-12-23). A search or a picked name is not indexed. */
export const SONGS_LIST: ListAddress<SongListQuery> = {
  path: "/songs",
  defaults: { q: "", sort: "plays", dir: "", group: "", wrote: "", sang: "", with: "" },
  filters: ["q", "group", "wrote", "sang", "with"],
};

/** Every song, in title order (a leading article ignored: "The Wheel" sorts under W). */
export function songsByTitle(
  rows: PublicSongRow[],
  names: SongListNames = { wrote: [], sang: [], with: [] },
  picked: PublicSongList["picked"] = null,
  groups: SongListGroups = { options: [], on: null },
): PublicSongList {
  return { rows: [...rows].sort((a, b) => compareNames(a.title, b.title)), total: rows.filter((row) => row.plays > 0).length, names, picked, groups };
}
