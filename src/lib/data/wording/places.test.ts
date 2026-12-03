import { describe, expect, it } from "vitest";
import { isTownKind, isVenueKind, kindText, nameUseText, placeSummary, showsText } from "@/lib/data/wording";

describe("place kinds", () => {
  it("treats countries, regions, cities and villages as areas, and everything else as a venue", () => {
    for (const kind of ["country", "region", "city", "village"]) expect(isVenueKind(kind)).toBe(false);
    for (const kind of ["hall", "stage", "campus", "park", "farm", null]) expect(isVenueKind(kind)).toBe(true);
    expect(isTownKind("city")).toBe(true);
    expect(isTownKind("village")).toBe(true);
    expect(isTownKind("hall")).toBe(false);
    expect(isTownKind(null)).toBe(false);
  });
  it("words a kind in sentence case", () => {
    expect(kindText("hall")).toBe("Hall");
    expect(kindText(null)).toBe("Place");
  });
});

describe("showsText", () => {
  it("counts in words", () => {
    expect(showsText(0)).toBe("No shows");
    expect(showsText(1)).toBe("1 show");
    expect(showsText(12)).toBe("12 shows");
  });
});

describe("nameUseText", () => {
  it("gives the range from the shows, never a typed date", () => {
    expect(nameUseText({ name: "A", latest: false, shows: 3, first: "May 1, 1977", last: "June 2, 1978" })).toBe("Used at 3 shows, from May 1, 1977 to June 2, 1978.");
    expect(nameUseText({ name: "A", latest: false, shows: 1, first: "May 1, 1977", last: "May 1, 1977" })).toBe("Used at one show, on May 1, 1977.");
  });
  it("says so when no show uses a name", () => {
    expect(nameUseText({ name: "A", latest: false, shows: 0, first: null, last: null })).toBe("No show uses it yet.");
    expect(nameUseText({ name: "A", latest: true, shows: 0, first: null, last: null })).toMatch(/latest name/);
  });
});

describe("placeSummary", () => {
  const base = { name: "Grand Hall", kind: "hall", isVenue: true, parent: "Test City", totalShows: 4, first: "May 1, 1977", last: "June 2, 1980" };
  it("says what the place is, where, and how many shows", () => {
    expect(placeSummary(base)).toBe("Grand Hall is a hall in Test City. The archive records 4 shows at it, from May 1, 1977 to June 2, 1980.");
  });
  it("handles one show, no show, an area and a place with no kind", () => {
    expect(placeSummary({ ...base, totalShows: 1 })).toMatch(/records one show at it, on May 1, 1977\.$/);
    expect(placeSummary({ ...base, totalShows: 0, first: null, last: null })).toMatch(/records no show at it yet\.$/);
    expect(placeSummary({ ...base, name: "Test City", kind: "city", isVenue: false, parent: null })).toMatch(/^Test City is a city\. The archive records 4 shows there/);
    expect(placeSummary({ ...base, kind: null, parent: null })).toMatch(/^Grand Hall is a place\./);
  });
});
