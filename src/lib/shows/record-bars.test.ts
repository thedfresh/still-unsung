import { describe, expect, it } from "vitest";
import { linkPills, listFilterHref, NO_LINK_FILTERS, barHref, parseFixedRecord, pickFind, pickHref, pickLabel, pickOptionsHref, type LinkFilters } from "./link-filters";
import { yearPeriod } from "./period";
import { bandBar, barQuery, filteredShows, placeBar, searchBar, songBar, type RecordFilters } from "./record-bars";
import { browserFilterOf, NO_BROWSER_FILTER } from "./show-filters";

// The filter row of a record page (HSA-676): its controls, and the page and tab its addresses keep. Invented names.

const town = { slug: "testville", isVenue: false, totalShows: 9 };
const hall = { slug: "test-hall", isVenue: true, totalShows: 9 };
const band = { slug: "comfort", totalShows: 9 };
const setlists = placeBar(town, "setlists")!;
const dates = placeBar(town, "dates")!;
const who: LinkFilters = { ...NO_LINK_FILTERS, picks: [{ key: "who", value: "band:comfort", label: "Comfort", found: 1 }] };
const filter = { ...NO_BROWSER_FILTER, dates: yearPeriod(1978), rec: true };

describe("which pages have a row, and its controls", () => {
  it("a town has it on both tabs, its places called Venue", () => {
    for (const bar of [dates, setlists]) expect(bar.filters).toEqual(["dates", "who", "place", "song", "kinds", "setlist", "rec"]);
    expect(pickLabel("place", dates)).toBe("Venue");
    expect(pickFind("place", 26, dates)).toBe("Search 26 venues");
    expect(pickLabel("place")).toBe("Place");
  });

  it("a venue and a band have it on Full setlists only, without the record's own kind", () => {
    expect(placeBar(hall, "dates")).toBeNull();
    expect(placeBar(hall, "setlists")?.filters).not.toContain("place");
    expect(bandBar(band, "dates")).toBeNull();
    expect(bandBar(band, "setlists")?.filters).toEqual(["dates", "place", "song", "kinds", "setlist", "rec"]);
    expect(pickLabel("place", bandBar(band, "setlists")!)).toBe("Place");
  });

  it("a page with a few shows has none", () => {
    expect(placeBar({ ...town, totalShows: 5 }, "dates")).toBeNull();
    expect(bandBar({ ...band, totalShows: 5 }, "setlists")).toBeNull();
  });
});

describe("the addresses of a record page's row", () => {
  it("a pick keeps the page, the tab and the browser's filters", () => {
    expect(pickHref("song", "tiger-song", filter, who, setlists)).toBe("/places/testville?date=1978&who=band%3Acomfort&song=tiger-song&rec=1&view=setlists");
    expect(pickHref("place", "test-hall", NO_BROWSER_FILTER, NO_LINK_FILTERS, dates)).toBe("/places/testville?place=test-hall");
  });

  it("the × of a pick and \"Clear all\" keep the tab", () => {
    expect(linkPills(who, NO_BROWSER_FILTER, setlists).map((pill) => [pill.label, pill.href])).toEqual([["Comfort", "/places/testville?view=setlists"]]);
    expect(barHref(setlists)).toBe("/places/testville?view=setlists");
    expect(barHref(dates)).toBe("/places/testville");
  });

  it("reads back what it wrote", () => {
    const query = barQuery(setlists, Object.fromEntries(new URLSearchParams(listFilterHref(filter, who, setlists).split("?")[1])));
    expect(browserFilterOf(query)).toEqual(filter);
    expect(query.who).toBe("band:comfort");
  });

  it("asks for a picker's names with the page's record", () => {
    const href = pickOptionsHref("place", NO_BROWSER_FILTER, who, setlists);
    const params = new URL(href, "https://example.test").searchParams;
    expect(Object.fromEntries(params)).toEqual({ who: "band:comfort", pick: "place", record: "place:testville" });
    expect(parseFixedRecord(params.get("record")!)).toEqual({ kind: "Place", slug: "testville" });
    for (const text of ["", "work:x", "place:", "constructor:x", "place:A b"]) expect(parseFixedRecord(text), text).toBeNull();
  });

  it("names a song page's record as its address does: song:<slug>", () => {
    const bar = songBar({ slug: "tiger-song", rows: 9 }, "setlists")!;
    const params = new URL(pickOptionsHref("who", NO_BROWSER_FILTER, NO_LINK_FILTERS, bar), "https://example.test").searchParams;
    expect(params.get("record")).toBe("song:tiger-song");
    expect(parseFixedRecord("song:tiger-song")).toEqual({ kind: "Work", slug: "tiger-song" });
  });
});

describe("a song page's row (HSA-677)", () => {
  it("is on both tabs, with Dates, Band or player, Place and Has a recording, and no Song", () => {
    for (const view of ["dates", "setlists"] as const) expect(songBar({ slug: "tiger-song", rows: 6 }, view)?.filters).toEqual(["dates", "who", "place", "rec"]);
    expect(barHref(songBar({ slug: "tiger-song", rows: 6 }, "setlists")!)).toBe("/songs/tiger-song?view=setlists");
  });

  it("is not on a song with a few rows", () => {
    expect(songBar({ slug: "tiger-song", rows: 5 }, "dates")).toBeNull();
  });
});

describe("the filters a row reads", () => {
  it("passes over a filter it has no control for", () => {
    const query = barQuery(bandBar(band, "setlists")!, { who: "band:other", place: "test-hall", band: "comfort", all: "1", kind: ["studio", "zzz"] });
    expect([query.who, query.place, query.band, query.all, query.kind, query.unread]).toEqual(["", "test-hall", [], false, ["studio"], ["kind=zzz"]]);
  });
});

describe("the shows the server's filters leave", () => {
  const flag = (id: number) => ({ id, year: 1978, month: 5, day: id, group: "ad-hoc" as const, kind: "other" as const, spoken: false, rec: false, setlist: false });
  const shows = { rows: [{ id: 1 }, { id: 2 }], flags: [flag(1), flag(2)] };
  const filters = (passing: RecordFilters["passing"]): RecordFilters => ({ bar: dates, links: who, passing });

  it("are the record's own that pass, in their order; all of them with no name picked", () => {
    expect(filteredShows(shows, filters(new Set([2, 99]))).rows).toEqual([{ id: 2 }]);
    expect(filteredShows(shows, filters(new Set([2, 99]))).flags.map((one) => one.id)).toEqual([2]);
    expect(filteredShows(shows, filters(null)).rows).toHaveLength(2);
    expect(filteredShows(shows, null).rows).toHaveLength(2);
  });
});

describe("the search page's row over the best match (HSA-678)", () => {
  const rows = 9;
  const bar = (kind: "Place" | "Band" | "Work" | "Person", isVenue = false) => searchBar({ record: { kind, slug: "invented" }, isVenue, rows }, "a & b")!;

  it("has the controls of the record's own page, and none for a few shows", () => {
    expect(bar("Place").filters).toEqual(setlists.filters);
    expect(pickLabel("place", bar("Place"))).toBe("Venue");
    expect(bar("Place", true).filters).toEqual(placeBar(hall, "setlists")!.filters);
    expect(bar("Band").filters).toEqual(bandBar(band, "setlists")!.filters);
    expect(bar("Work").filters).toEqual(songBar({ slug: "invented", rows }, "setlists")!.filters);
    expect(bar("Person").filters).toContain("who");
    expect(searchBar({ record: { kind: "Place", slug: "invented" }, isVenue: false, rows: 5 }, "a")).toBeNull();
  });

  it("keeps the searched text, escaped, in a pick, in its × and in \"Clear all\"", () => {
    const town = bar("Place");
    expect(pickHref("song", "tiger-song", filter, who, town)).toBe("/search?date=1978&who=band%3Acomfort&song=tiger-song&rec=1&q=a+%26+b");
    expect(linkPills(who, NO_BROWSER_FILTER, town).map((pill) => pill.href)).toEqual(["/search?q=a+%26+b"]);
    expect(barHref(town)).toBe("/search?q=a+%26+b");
    expect(new URL(pickHref("song", "tiger-song", filter, who, town), "https://example.test").searchParams.get("q")).toBe("a & b");
  });
});
