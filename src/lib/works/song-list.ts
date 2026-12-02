/**
 * The song list's rules (A3.1): filter, sort and page, and the addresses of its views. Pure: no
 * database, no React. The sort, the search and the page live in the address, so every view is a
 * plain link and works with no JavaScript.
 */
import type { PublicSongList, PublicSongRow } from "@/lib/data/public/work-types";
import { compareNames } from "@/lib/order/names";
import { compareShowOrder } from "@/lib/order/show-order";
import type { SongListQuery } from "@/lib/validation/song-list";

/** A list longer than 200 rows is split into pages (CONVENTIONS section 8). */
export const SONGS_PER_PAGE = 100;

/** Two shows by their place in the show order, where a song with no play sorts last in every order. */
function byShow(a: number | null, b: number | null, dir: 1 | -1): number {
  if (a === null || b === null) return (a === null ? 1 : 0) - (b === null ? 1 : 0);
  return dir * compareShowOrder({ ordinal: a }, { ordinal: b });
}

function sorter(sort: SongListQuery["sort"]): (a: PublicSongRow, b: PublicSongRow) => number {
  switch (sort) {
    case "plays":
      return (a, b) => b.plays - a.plays || compareNames(a.title, b.title);
    case "first":
      return (a, b) => byShow(a.firstOrdinal, b.firstOrdinal, 1) || compareNames(a.title, b.title);
    case "last":
      return (a, b) => byShow(a.lastOrdinal, b.lastOrdinal, -1) || compareNames(a.title, b.title);
    default:
      // Article-stripping sort: "The Wheel" sorts under W (`sortName`).
      return (a, b) => compareNames(a.title, b.title);
  }
}

/** Apply the played filter, sort and cut one page. The counts for the filter's labels come first. */
export function pageSongRows(rows: PublicSongRow[], query: SongListQuery): PublicSongList {
  const playedCount = rows.filter((row) => row.plays > 0).length;
  const neverPlayedCount = rows.length - playedCount;
  const kept = rows.filter((row) => (query.played === "played" ? row.plays > 0 : query.played === "never" ? row.plays === 0 : true));
  const sorted = [...kept].sort(sorter(query.sort));
  const pages = Math.max(1, Math.ceil(sorted.length / SONGS_PER_PAGE));
  const page = Math.min(query.page, pages);
  return {
    rows: sorted.slice((page - 1) * SONGS_PER_PAGE, page * SONGS_PER_PAGE),
    total: sorted.length,
    page,
    pages,
    playedCount,
    neverPlayedCount,
  };
}

/** The address of a view of the song list. Default values stay out, so the plain list is `/songs`. */
export function songListHref(query: Partial<SongListQuery>): string {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.sort && query.sort !== "title") params.set("sort", query.sort);
  if (query.played && query.played !== "all") params.set("played", query.played);
  if (query.page && query.page > 1) params.set("page", String(query.page));
  const text = params.toString();
  return text ? `/songs?${text}` : "/songs";
}

/** True when the view is the plain list: no search, no filter. Only it is indexed. */
export function isPlainSongList(query: SongListQuery): boolean {
  return query.q === "" && query.played === "all";
}
