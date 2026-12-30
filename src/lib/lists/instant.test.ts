import { describe, expect, it } from "vitest";
import { compareNames } from "@/lib/order/names";
import { countedShown, holdsSearch, inTab, instantHref, keptParams, nameRanks, nextDir, searchKey, shownGroups, sortHref, sortRows, sortValues, stateOf, type InstantColumn } from "./instant";

describe("countedShown", () => {
  const row = (key: string, uncounted?: boolean) => ({ key, cells: {}, values: {}, names: [key], uncounted });
  it("leaves an uncounted row out of the shown count and the total", () => {
    const rows = [row("a"), row("b"), row("studio", true)];
    expect(countedShown(rows, new Set(["a", "studio"]))).toEqual({ shown: 1, total: 2 });
    expect(countedShown(rows, new Set())).toEqual({ shown: 0, total: 2 });
  });
  it("counts the uncounted rows when only they show, so it does not say that nothing matches", () => {
    const rows = [row("a"), row("b"), row("studio", true), row("fragment", true)];
    expect(countedShown(rows, new Set(["studio"]))).toEqual({ shown: 1, total: 1 });
    expect(countedShown(rows, new Set(["studio", "fragment"]))).toEqual({ shown: 2, total: 2 });
  });
  it("counts the rows of a list where none counts, so it does not say that nothing matches", () => {
    const rows = [row("fragment", true), row("studio", true)];
    expect(countedShown(rows, new Set(["fragment", "studio"]))).toEqual({ shown: 2, total: 2 });
    expect(countedShown(rows, new Set())).toEqual({ shown: 0, total: 2 });
  });
});

// Invented names only.
describe("the instant list's search", () => {
  const key = searchKey(["Café Lumière", "The Blue Fern", "Ørsted Hall"]);

  it("ignores case and accents, and matches anywhere in a name", () => {
    expect(holdsSearch(key, "CAFE")).toBe(true);
    expect(holdsSearch(key, "lumiere")).toBe(true);
    expect(holdsSearch(key, "mièr")).toBe(true);
    expect(holdsSearch(key, "blue fern")).toBe(true);
    expect(holdsSearch(key, "orsted")).toBe(true);
    expect(holdsSearch(key, "fern hall")).toBe(false);
  });

  it("never matches across two names", () => {
    // "fern" ends one name and "orsted" starts the next: together they are not a name.
    expect(holdsSearch(key, "fernorsted")).toBe(false);
  });

  it("holds every row for an empty search or one of punctuation only", () => {
    expect(holdsSearch(key, "")).toBe(true);
    expect(holdsSearch(key, "  ")).toBe(true);
    expect(holdsSearch(key, "&")).toBe(true);
  });

  it("puts a row with no tab under All only", () => {
    expect(inTab({ tab: null }, "")).toBe(true);
    expect(inTab({ tab: null }, "hunter")).toBe(false);
    expect(inTab({ tab: "hunter" }, "hunter")).toBe(true);
    expect(inTab({ tab: "others" }, "hunter")).toBe(false);
  });
});

describe("the instant list's sort", () => {
  const row = (name: number, plays: number | null, gap: number | null) => ({ key: `r${name}`, values: { name, plays, gap } });
  const rows = [row(2, 5, 3), row(0, 5, null), row(3, 9, 0), row(1, 1, null)];
  const keys = (sorted: { key: string }[]) => sorted.map((one) => one.key);

  it("sorts both ways, and breaks a tie by name A to Z in both directions", () => {
    expect(keys(sortRows(rows, "plays", "desc"))).toEqual(["r3", "r0", "r2", "r1"]);
    expect(keys(sortRows(rows, "plays", "asc"))).toEqual(["r1", "r0", "r2", "r3"]);
  });

  it("puts a missing gap last in both directions", () => {
    expect(keys(sortRows(rows, "gap", "asc"))).toEqual(["r3", "r2", "r0", "r1"]);
    expect(keys(sortRows(rows, "gap", "desc"))).toEqual(["r2", "r3", "r0", "r1"]);
  });

  it("does not change the rows it was given", () => {
    sortRows(rows, "plays", "asc");
    expect(keys(rows)).toEqual(["r2", "r0", "r3", "r1"]);
  });

  it("ranks names with the article ignored, and equal names share a rank", () => {
    const names = ["The Wheel", "Alpha", "Zed", "Beta", "Alpha"];
    const ranks = nameRanks(names, (name) => name, (a, b) => compareNames(a, b));
    expect(ranks.get("Alpha")).toBe(0);
    expect(ranks.get("Beta")).toBe(2);
    expect(ranks.get("The Wheel")).toBe(3);
    expect(ranks.get("Zed")).toBe(4);
  });

  it("reverses on a second tap, and starts a new column in its first direction", () => {
    const plays: InstantColumn = { key: "plays", label: "Plays", firstDir: "desc" };
    expect(nextDir({ sort: "title", dir: "asc" }, plays)).toBe("desc");
    expect(nextDir({ sort: "plays", dir: "desc" }, plays)).toBe("asc");
    expect(nextDir({ sort: "plays", dir: "asc" }, plays)).toBe("desc");
  });
});

describe("the instant list's address", () => {
  const columns: InstantColumn[] = [
    { key: "title", label: "Song", firstDir: "asc" },
    { key: "plays", label: "Plays", firstDir: "desc" },
    { key: "town", label: "Town" },
  ];

  it("reads a missing direction as the column's first, and a bad sort as the default", () => {
    expect(stateOf({ q: "", sort: "plays", dir: "", tab: "" }, columns, "title")).toEqual({ q: "", sort: "plays", dir: "desc", tab: "" });
    expect(stateOf({ q: "", sort: "town", dir: "", tab: "" }, columns, "title")).toEqual({ q: "", sort: "title", dir: "asc", tab: "" });
  });

  it("reads an unknown tab as All, and keeps at most 100 characters of the search", () => {
    const tabs = ["", "hunter", "others"];
    expect(stateOf({ q: "", sort: "", dir: "", tab: "bogus" }, columns, "title", tabs).tab).toBe("");
    expect(stateOf({ q: "", sort: "", dir: "", tab: "hunter" }, columns, "title", tabs).tab).toBe("hunter");
    expect(stateOf({ q: "x".repeat(150), sort: "", dir: "", tab: "" }, columns, "title", tabs).q).toHaveLength(100);
    expect(stateOf({ q: "x", sort: "plays", dir: "asc", tab: "hunter" }, columns, "title")).toEqual({ q: "x", sort: "plays", dir: "asc", tab: "hunter" });
  });

  it("leaves defaults out, keeps the server's filters, and drops the old page parameter", () => {
    const defaults = { sort: "title", dir: "asc" } as const;
    expect(instantHref("/songs", "", { q: "", sort: "title", dir: "asc", tab: "" }, defaults, "wrote")).toBe("/songs");
    expect(instantHref("/songs", "?sang=Ann&page=3", { q: " fern ", sort: "plays", dir: "desc", tab: "hunter" }, defaults, "wrote")).toBe("/songs?sang=Ann&q=fern&sort=plays&dir=desc&wrote=hunter");
    expect(instantHref("/songs", "?q=old&sort=plays&dir=desc", { q: "", sort: "title", dir: "desc", tab: "" }, defaults, "wrote")).toBe("/songs?dir=desc");
  });
});

// HSA-557: the tables on record pages sort in the browser with the same rules.
describe("a record page's sorted table", () => {
  const keys = (list: { key: string }[]) => list.map((one) => one.key);

  it("turns text into ranks in the name order, keeps numbers, and gives an empty value null", () => {
    // Invented rows: a title, a gap, and the row's place in the table's own order.
    const rows = [
      { title: "The Zebra Walk", gap: 4 },
      { title: "", gap: null },
      { title: "Alpha Song", gap: 0 },
      { title: "Alpha Song", gap: 12 },
    ];
    const values = sortValues(rows, { order: (_row, i) => i, title: (row) => row.title, gap: (row) => row.gap }, compareNames);
    expect(values.map((one) => one.order)).toEqual([0, 1, 2, 3]);
    // "The" is ignored, so Zebra comes after Alpha; two names that compare equal share a rank.
    expect(values.map((one) => one.title)).toEqual([2, null, 0, 0]);
    expect(values.map((one) => one.gap)).toEqual([4, null, 0, 12]);
  });

  it("breaks a tie by the table's own order, not by name, in both directions", () => {
    const rows = [
      { key: "late", values: { date: 2, band: 0 } },
      { key: "early", values: { date: 0, band: 0 } },
      { key: "other", values: { date: 1, band: 1 } },
    ];
    expect(keys(sortRows(rows, "band", "asc", "date"))).toEqual(["early", "late", "other"]);
    expect(keys(sortRows(rows, "band", "desc", "date"))).toEqual(["other", "early", "late"]);
  });

  it("writes the sort to the address, keeps the other parameters and the anchor, and drops an old page", () => {
    const defaults = { sort: "date", dir: "asc" } as const;
    expect(sortHref("/songs/alpha", "?page=2", "#performances-section", { sort: "after", dir: "asc" }, defaults)).toBe("/songs/alpha?sort=after&dir=asc#performances-section");
    expect(sortHref("/shows/x", "?view=complete&sort=gap&dir=desc", "", { sort: "date", dir: "asc" }, defaults)).toBe("/shows/x?view=complete");
    expect(sortHref("/people/jane", "", "", { sort: "date", dir: "desc" }, defaults)).toBe("/people/jane?dir=desc");
  });

  it("carries every other parameter into the no-script form", () => {
    expect(keptParams("view=complete&sort=gap&dir=desc&page=3")).toEqual([["view", "complete"]]);
  });
});

describe("the groups above an instant table", () => {
  // Invented: country A (name rank 0, 9 shows, first at 5) and B (rank 1, 20 shows, first at 1).
  const groups = [
    { key: "a", values: { name: 0, shows: 9, first: 5 } },
    { key: "b", values: { name: 1, shows: 20, first: 1 } },
    { key: "c", values: { name: 2, shows: 3, first: null } },
  ];
  const rows = [
    { key: "v1", group: "a" },
    { key: "v2", group: "b" },
    { key: "v3", group: "b" },
    { key: "v4", group: null },
  ];
  const keys = (list: { key: string }[]) => list.map((one) => one.key);

  it("shows only the groups with a row in view", () => {
    expect(keys(shownGroups(groups, rows, new Set(["v1", "v2", "v3", "v4"]), "name", "asc"))).toEqual(["a", "b"]);
    expect(keys(shownGroups(groups, rows, new Set(["v3"]), "name", "asc"))).toEqual(["b"]);
    expect(shownGroups(groups, rows, new Set(["v4"]), "name", "asc")).toEqual([]);
  });

  it("follows the table's sort column and direction, by the group's own values", () => {
    const all = new Set(["v1", "v2"]);
    expect(keys(shownGroups(groups, rows, all, "shows", "desc"))).toEqual(["b", "a"]);
    expect(keys(shownGroups(groups, rows, all, "shows", "asc"))).toEqual(["a", "b"]);
    expect(keys(shownGroups(groups, rows, all, "first", "asc"))).toEqual(["b", "a"]);
    expect(keys(shownGroups(groups, rows, all, "name", "desc"))).toEqual(["b", "a"]);
  });
});
