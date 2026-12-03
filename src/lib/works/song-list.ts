/**
 * The song list's rules (P7): sort and page, and the address of the list. Pure: no
 * database, no React. Paging and the addresses of the views come from the list kit (`src/lib/lists/`).
 */
import type { PublicSongList, PublicSongRow } from "@/lib/data/public/work-types";
import type { ListAddress } from "@/lib/lists/address";
import { cutPage } from "@/lib/lists/pages";
import { compareNames } from "@/lib/order/names";
import type { SongListQuery } from "@/lib/validation/song-list";

/** A list longer than 200 rows is split into pages (CONVENTIONS section 8). */
export const SONGS_PER_PAGE = 100;

/** The song list: `/songs`, sorted by title, every song played. A search or a filter is not indexed. */
export const SONGS_LIST: ListAddress<SongListQuery> = {
  path: "/songs",
  defaults: { q: "", sort: "title", wrote: "", sang: "", with: "", page: 1 },
  filters: ["q", "wrote", "sang", "with"],
};

/** Two shows by their place in the show index, where a song with no play sorts last in every order. */
function byShow(a: number | null, b: number | null, dir: 1 | -1): number {
  if (a === null || b === null) return (a === null ? 1 : 0) - (b === null ? 1 : 0);
  return dir * (a - b);
}

function sorter(sort: SongListQuery["sort"]): (a: PublicSongRow, b: PublicSongRow) => number {
  switch (sort) {
    case "plays":
      return (a, b) => b.plays - a.plays || compareNames(a.title, b.title);
    case "first":
      return (a, b) => byShow(a.firstPosition, b.firstPosition, 1) || compareNames(a.title, b.title);
    case "last":
      return (a, b) => byShow(a.lastPosition, b.lastPosition, -1) || compareNames(a.title, b.title);
    default:
      // Article-stripping sort: "The Wheel" sorts under W (`sortName`).
      return (a, b) => compareNames(a.title, b.title);
  }
}

/** Sort the songs and cut one page. The filters ran before, on the module answers. */
export function pageSongRows(rows: PublicSongRow[], query: SongListQuery): PublicSongList {
  return cutPage([...rows].sort(sorter(query.sort)), query.page, SONGS_PER_PAGE);
}
