import { describe, expect, it } from "vitest";
import type { PublicShowLabel, PublicSongRow } from "@/lib/data/public/work-types";
import { songListParamsSchema, songPageParamsSchema, parseQuery } from "@/lib/validation/song-list";
import { isPlainSongList, pageSongRows, songListHref, SONGS_PER_PAGE } from "./song-list";

function show(id: number, year: number, month: number | null = null, day: number | null = null): PublicShowLabel {
  return {
    id,
    slug: `show-${id}`,
    date: { dateYear: year, dateMonth: month, dateDay: day, dateEndYear: null, dateEndMonth: null, dateEndDay: null, dateAsWritten: null, dateCertainty: "CONFIRMED" },
    placeName: null,
    placeCertainty: "CONFIRMED",
  };
}

/** Each test show's place in the show order (from the view `show_order`): 1977, 1978, 1978-05, 1980-01-02, 1990. */
const ORDINAL: Record<number, number> = { 3: 1, 5: 2, 1: 3, 4: 4, 2: 5 };

function row(id: number, title: string, plays = 0, first: PublicShowLabel | null = null, last: PublicShowLabel | null = null): PublicSongRow {
  const ordinal = (show: PublicShowLabel | null) => (show ? ORDINAL[show.id] : null);
  return { id, title, slug: `song-${id}`, plays, first, last, firstOrdinal: ordinal(first), lastOrdinal: ordinal(last) };
}

const query = (over: Record<string, string> = {}) => parseQuery(songListParamsSchema, over);

const rows = [
  row(1, "The Wheel", 3, show(1, 1978, 5), show(2, 1990)),
  row(2, "Alligator", 10, show(3, 1977), show(4, 1980, 1, 2)),
  row(3, "Unplayed Tune"),
  row(4, "Box of Rain", 1, show(5, 1978), show(5, 1978)),
];

describe("pageSongRows", () => {
  it("sorts by title without a leading article by default", () => {
    expect(pageSongRows(rows, query()).rows.map((r) => r.title)).toEqual(["Alligator", "Box of Rain", "Unplayed Tune", "The Wheel"]);
  });

  it("sorts by plays, first and last; a song never played sorts last", () => {
    expect(pageSongRows(rows, query({ sort: "plays" })).rows.map((r) => r.id)).toEqual([2, 1, 4, 3]);
    // The first and last shows sort by their place in the show order, not by their dates.
    expect(pageSongRows(rows, query({ sort: "first" })).rows.map((r) => r.id)).toEqual([2, 4, 1, 3]);
    expect(pageSongRows(rows, query({ sort: "last" })).rows.map((r) => r.id)).toEqual([1, 2, 4, 3]);
  });

  it("filters played and never played, and counts both before the filter", () => {
    const never = pageSongRows(rows, query({ played: "never" }));
    expect(never.rows.map((r) => r.title)).toEqual(["Unplayed Tune"]);
    expect([never.playedCount, never.neverPlayedCount]).toEqual([3, 1]);
    expect(pageSongRows(rows, query({ played: "played" })).total).toBe(3);
  });

  it("cuts pages and keeps a page past the end on the last page", () => {
    const many = Array.from({ length: SONGS_PER_PAGE + 5 }, (_, i) => row(100 + i, `Song ${String(i).padStart(3, "0")}`));
    const second = pageSongRows(many, query({ page: "9" }));
    expect([second.page, second.pages, second.rows.length]).toEqual([2, 2, 5]);
  });
});

describe("the song list's addresses", () => {
  it("falls back to the defaults for bad values", () => {
    expect(query({ sort: "nonsense", played: "x", page: "-3", q: "  rain " })).toEqual({ q: "rain", sort: "title", played: "all", page: 1 });
  });

  it("leaves default values out of the address", () => {
    expect(songListHref({ q: "", sort: "title", played: "all", page: 1 })).toBe("/songs");
    expect(songListHref({ q: "box of rain", sort: "plays", played: "never", page: 2 })).toBe("/songs?q=box+of+rain&sort=plays&played=never&page=2");
  });

  it("reads the song page's fragments checkbox: only `fragments=1` ticks it", () => {
    expect(parseQuery(songPageParamsSchema, { fragments: "1", page: "2" })).toEqual({ page: 2, fragments: true });
    expect(parseQuery(songPageParamsSchema, {})).toEqual({ page: 1, fragments: false });
    expect(parseQuery(songPageParamsSchema, { fragments: ["yes", "1"] })).toEqual({ page: 1, fragments: false });
  });

  it("indexes only the plain list", () => {
    expect(isPlainSongList(query())).toBe(true);
    expect(isPlainSongList(query({ sort: "plays", page: "2" }))).toBe(true);
    expect(isPlainSongList(query({ q: "rain" }))).toBe(false);
    expect(isPlainSongList(query({ played: "never" }))).toBe(false);
  });
});
