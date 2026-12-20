import { describe, expect, it } from "vitest";
import type { PublicShowLine } from "@/lib/data/public/card-types";
import type { PublicPersonShow } from "@/lib/data/public/band-types";
import type { PublicPerformance, PublicShowLabel } from "@/lib/data/public/work-types";
import type { DetailsRow } from "@/lib/shows/details";
import { sortRows, type SortDir } from "@/lib/lists/instant";
import { personShowRows } from "@/components/ui/person/person-show-table";
import { placeShowRows } from "@/components/ui/place/place-show-table";
import { setRows } from "@/components/ui/show/verbose-view";
import { performanceRows } from "@/components/ui/song/performance-table";
import type { SortRow } from "./sort-table";

// HSA-557: every column of every public table sorts. Each test sorts one table by each of its
// columns, both ways, and reads the rows' keys. All names are invented.

/** The keys of the rows sorted by a column; ties keep the table's own order (`tie`). */
function order(rows: SortRow[], sort: string, dir: SortDir, tie: string): string[] {
  return sortRows(rows, sort, dir, tie).map((row) => row.key);
}

const date = { dateYear: 1980, dateMonth: 1, dateDay: 1, dateEndYear: null, dateEndMonth: null, dateEndDay: null, dateAsWritten: null, dateCertainty: "CONFIRMED" };

function show(id: number, venue: string): PublicShowLabel {
  return { id, slug: `show-${id}`, date, placeName: venue, placeLine: [{ name: venue }, { name: "Invented Town" }], placeCertainty: "CONFIRMED", timeText: null } as unknown as PublicShowLabel;
}

describe("the song page's table: every column sorts, next song too", () => {
  const play = (id: number, over: Partial<PublicPerformance>): PublicPerformance => ({
    show: show(id, "Hall B"),
    segmentId: id * 10,
    before: null,
    after: null,
    gap: null,
    kind: "played",
    mark: null,
    band: null,
    showBand: null,
    set: null,
    ...over,
  });
  // In the show order: 1, 2, 3. The second is a soundcheck: it sorts with the others and stays muted.
  const rows = performanceRows([
    play(1, { show: show(1, "Hall C"), band: { name: "Zed Band", slug: null }, set: "Set 2", before: { title: "Gamma", href: null }, after: { title: "Beta", href: null }, mark: "first" }),
    play(2, { show: show(2, "Hall A"), band: { name: "Alpha Band", slug: null }, set: "Set 1", before: { title: "Alpha", href: null }, after: { title: "Delta", href: null }, kind: "soundcheck" }),
    play(3, { show: show(3, "The Hall B"), band: { name: "The Middle Band", slug: null }, set: "Encore", after: { title: "Alpha", href: null }, gap: 4 }),
  ]);
  const by = (sort: string, dir: SortDir) => order(rows, sort, dir, "date").map((key) => key.split("-")[0]);

  it("sorts by date, band, venue and set, both ways", () => {
    expect(by("date", "asc")).toEqual(["1", "2", "3"]);
    expect(by("date", "desc")).toEqual(["3", "2", "1"]);
    expect(by("band", "asc")).toEqual(["2", "3", "1"]);
    expect(by("band", "desc")).toEqual(["1", "3", "2"]);
    expect(by("venue", "asc")).toEqual(["2", "3", "1"]);
    expect(by("set", "asc")).toEqual(["3", "2", "1"]);
  });

  it("sorts by the previous and the next song; a row with no song sorts last both ways", () => {
    expect(by("before", "asc")).toEqual(["2", "1", "3"]);
    expect(by("before", "desc")).toEqual(["1", "2", "3"]);
    expect(by("after", "asc")).toEqual(["3", "1", "2"]);
    expect(by("after", "desc")).toEqual(["2", "1", "3"]);
  });

  it("sorts by gap and notes, an empty value last", () => {
    expect(by("gap", "desc")).toEqual(["3", "1", "2"]);
    // Notes: "First known performance" and "soundcheck"; the plain play has none.
    expect(by("notes", "asc")).toEqual(["1", "2", "3"]);
    expect(by("notes", "desc")).toEqual(["2", "1", "3"]);
  });

  it("keeps the soundcheck muted and each row's band stripe", () => {
    expect(rows.map((row) => row.muted)).toEqual([false, true, false]);
    expect(rows.every((row) => row.band === null)).toBe(true);
  });
});

describe("a person page's table: every column sorts, the place too", () => {
  const appearance = (id: number, venue: string, over: Partial<PublicPersonShow>): PublicPersonShow => ({
    show: show(id, venue),
    role: "member",
    band: null,
    showBand: null,
    instruments: [],
    sings: false,
    certainty: "CONFIRMED",
    kind: null,
    ...over,
  });
  const rows = personShowRows([
    appearance(1, "Hall C", { band: { id: 1, slug: null, name: "Zed Band", isHunterBand: false }, instruments: ["guitar"] }),
    appearance(2, "Hall A", { role: "guest", instruments: ["bass"] }),
    appearance(3, "Hall B", { band: { id: 2, slug: null, name: "Alpha Band", isHunterBand: false } }),
  ]);
  const by = (sort: string, dir: SortDir) => order(rows, sort, dir, "date");

  it("sorts by date, band, place and role, both ways", () => {
    expect(by("date", "desc")).toEqual(["3", "2", "1"]);
    expect(by("band", "asc")).toEqual(["3", "1", "2"]);
    expect(by("venue", "asc")).toEqual(["2", "3", "1"]);
    expect(by("venue", "desc")).toEqual(["1", "3", "2"]);
    expect(by("role", "asc")).toEqual(["2", "1", "3"]);
  });

  it("sorts by instruments, an empty cell last", () => {
    expect(by("instruments", "asc")).toEqual(["2", "1", "3"]);
    expect(by("instruments", "desc")).toEqual(["1", "2", "3"]);
  });

  it("has no songs-sung column: the setlists stay on the show pages", () => {
    expect(rows.every((row) => !("sang" in row.cells) && !("sang" in row.values))).toBe(true);
  });
});

describe("a place page's table: every column sorts", () => {
  const card = (id: number, venue: string, band: string | null) =>
    ({ id, slug: `show-${id}`, kind: null, band: band ? { name: band, slug: null, isHunterBand: false } : null, placeLine: [{ name: venue }], placeCertainty: "CONFIRMED", date }) as unknown as PublicShowLine;
  const rows = placeShowRows([card(1, "Hall C", "Zed Band"), card(2, "Hall A", null), card(3, "Hall B", "Alpha Band")], "invented-town");
  const by = (sort: string, dir: SortDir) => order(rows, sort, dir, "date");

  it("sorts by date, band and venue, both ways; a show with no band sorts last", () => {
    expect(by("date", "desc")).toEqual(["3", "2", "1"]);
    expect(by("band", "asc")).toEqual(["3", "1", "2"]);
    expect(by("band", "desc")).toEqual(["1", "3", "2"]);
    expect(by("venue", "asc")).toEqual(["2", "3", "1"]);
  });
});

describe("a show page's set table: every column sorts, and its own order is the order played", () => {
  const row = (id: number, over: Partial<DetailsRow>): DetailsRow => ({ id, title: "", facts: [], lines: [], notes: [], gap: null, gapShows: null, number: id, kind: "song", ...over }) as DetailsRow;
  const rows = setRows([
    row(1, { title: "Gamma", gapShows: 2, facts: ["Sung by Jane Doe."] }),
    row(2, { title: "Stage talk", kind: "talk", number: null, notes: [{ id: 1, body: "A short story." }] }),
    row(3, { title: "Alpha", gapShows: 9, lines: [{ label: "With", items: ["Gus Roe"] }] }),
  ]);
  const by = (sort: string, dir: SortDir) => order(rows, sort, dir, "number");

  it("sorts by the order played, what, who, gap and notes", () => {
    expect(by("number", "asc")).toEqual(["1", "2", "3"]);
    expect(by("number", "desc")).toEqual(["3", "2", "1"]);
    expect(by("what", "asc")).toEqual(["3", "1", "2"]);
    expect(by("who", "asc")).toEqual(["1", "3", "2"]);
    expect(by("gap", "desc")).toEqual(["3", "1", "2"]);
    expect(by("notes", "asc")).toEqual(["2", "1", "3"]);
  });
});
