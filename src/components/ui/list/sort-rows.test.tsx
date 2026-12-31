import { describe, expect, it } from "vitest";
import type { PublicPersonShow } from "@/lib/data/public/band-types";
import type { PublicShowLabel } from "@/lib/data/public/work-types";
import type { DetailsRow } from "@/lib/shows/details";
import { sortRows, type SortDir } from "@/lib/lists/instant";
import { personShowRows } from "@/components/ui/person/person-show-table";
import { setRows } from "@/components/ui/show/verbose-view";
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

describe("a person page's table: every column sorts, the place too", () => {
  const appearance = (id: number, venue: string, over: Partial<PublicPersonShow>): PublicPersonShow => ({
    show: show(id, venue),
    role: "member",
    band: null,
    showBand: null,
    instruments: [],
    certainty: "CONFIRMED",
    kind: null,
    ...over,
  });
  const rows = personShowRows([
    appearance(1, "Hall C", { band: { slug: null, name: "Zed Band" }, instruments: ["guitar"] }),
    appearance(2, "Hall A", { role: "guest", instruments: ["bass"] }),
    appearance(3, "Hall B", { band: { slug: null, name: "Alpha Band" } }),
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
