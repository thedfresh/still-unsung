import { describe, expect, it } from "vitest";
import { SHOW_GRID, type ShowGridRow } from "@/lib/shows/index-grid";
import { foldedNames, gridHref, gridStateOf, nextGridDir, shownGridRows, type GridSpec } from "./grid";

// HSA-548: the rules of an admin index grid, filtered and sorted in the browser. Invented names only.

interface Row {
  id: number;
  name: string;
  shows: number | null;
  kind: string;
}

const SPEC: GridSpec<Row> = {
  sorts: [
    { key: "name", firstDir: "asc", value: (row) => row.name },
    { key: "shows", firstDir: "desc", value: (row) => row.shows },
  ],
  defaultSort: "name",
  tie: (a, b) => a.id - b.id,
  chips: ["kind"],
  keep: (row, chips) => !chips.kind || row.kind === chips.kind,
  names: (row) => [row.name],
  legacySorts: { "name-desc": { sort: "name", dir: "desc" } },
};

const ROWS: Row[] = [
  { id: 1, name: "The Café Lumière", shows: 3, kind: "venue" },
  { id: 2, name: "Blue Fern Hall", shows: null, kind: "venue" },
  { id: 3, name: "Ørsted Town", shows: 9, kind: "city" },
  { id: 4, name: "Another Barn", shows: 3, kind: "venue" },
];

const shown = (params: string) => shownGridRows(ROWS, gridStateOf(new URLSearchParams(params), SPEC), SPEC, foldedNames(ROWS, SPEC)).map((row) => row.id);

describe("the admin grid's state in the address", () => {
  it("reads the search, the sort, the direction and the chips; an unknown sort is the default", () => {
    expect(gridStateOf(new URLSearchParams("q=fern&sort=shows&kind=venue&page=2"), SPEC)).toEqual({ q: "fern", sort: "shows", dir: "desc", chips: { kind: "venue" } });
    expect(gridStateOf(new URLSearchParams("sort=nonsense&dir=desc"), SPEC)).toEqual({ q: "", sort: "name", dir: "desc", chips: {} });
  });

  it("opens an old address in its order", () => {
    expect(gridStateOf(new URLSearchParams("sort=name-desc"), SPEC)).toMatchObject({ sort: "name", dir: "desc" });
  });

  it("writes only what differs from the plain grid, keeps the server's params, and drops the page and `at`", () => {
    const state = gridStateOf(new URLSearchParams("q= fern &sort=shows&kind=venue"), SPEC);
    expect(gridHref("/admin/places", "place=4&page=3&at=9", state, SPEC)).toBe("/admin/places?place=4&q=fern&sort=shows&kind=venue");
    expect(gridHref("/admin/places", "", gridStateOf(new URLSearchParams("sort=name&dir=asc"), SPEC), SPEC)).toBe("/admin/places");
  });

  it("turns a heading's sort the other way on a second tap; another heading starts in its first direction", () => {
    expect(nextGridDir({ sort: "name", dir: "asc" }, SPEC.sorts[0])).toBe("desc");
    expect(nextGridDir({ sort: "name", dir: "desc" }, SPEC.sorts[0])).toBe("asc");
    expect(nextGridDir({ sort: "name", dir: "asc" }, SPEC.sorts[1])).toBe("desc");
  });
});

describe("the admin grid's rows", () => {
  it("matches the search as the public search does: case, accents and punctuation ignored", () => {
    expect(shown("q=CAFE")).toEqual([1]);
    expect(shown("q=lumiere")).toEqual([1]);
    expect(shown("q=orsted")).toEqual([3]);
    expect(shown("q=&")).toEqual([4, 2, 1, 3]);
  });

  it("sorts names by the one name sort (a leading article ignored), both ways", () => {
    expect(shown("")).toEqual([4, 2, 1, 3]);
    expect(shown("dir=desc")).toEqual([3, 1, 2, 4]);
  });

  it("sorts numbers by value, a missing value last both ways, a tie in the grid's own order", () => {
    expect(shown("sort=shows")).toEqual([3, 1, 4, 2]);
    expect(shown("sort=shows&dir=asc")).toEqual([1, 4, 3, 2]);
  });

  it("applies the chips and the search together", () => {
    expect(shown("kind=venue")).toEqual([4, 2, 1]);
    expect(shown("kind=venue&q=hall")).toEqual([2]);
    expect(shown("kind=city&q=hall")).toEqual([]);
  });
});

describe("the Shows grid (HSA-548)", () => {
  const show = (id: number, when: ShowGridRow["grid"]["when"], over: Partial<ShowGridRow["grid"]> = {}): ShowGridRow => ({
    id,
    band: null,
    placeName: "Invented Hall",
    segmentCount: 0,
    words: { done: 0, of: 0 },
    citations: 0,
    grid: { order: when.year === null ? null : id, minutes: null, changed: id, when, years: when.year === null ? [] : [when.year], group: "ad-hoc", status: "TOOK_PLACE", hidden: false, wordsNotDone: false, noSource: false, names: ["Invented Hall"], ...over },
  });
  const rows = [show(1, { year: 1980, month: 11, day: 14 }), show(2, { year: 1980, month: 12, day: null }), show(3, { year: null, month: null, day: null }, { names: ["Other Barn"] })];
  const ids = (params: string) => shownGridRows(rows, gridStateOf(new URLSearchParams(params), SHOW_GRID), SHOW_GRID).map((row) => row.id);

  it("finds a typed date by its parts, and other text by a place name", () => {
    expect(ids("q=1980")).toEqual([1, 2]);
    expect(ids("q=1980-11")).toEqual([1]);
    expect(ids("q=1980-11-14")).toEqual([1]);
    expect(ids("q=1980-12-01")).toEqual([]);
    expect(ids("q=barn")).toEqual([3]);
  });

  it("puts a show with no date last, oldest first or newest first", () => {
    expect(ids("")).toEqual([1, 2, 3]);
    expect(ids("dir=desc")).toEqual([2, 1, 3]);
  });
});
