import { describe, expect, it } from "vitest";
import { asNameText, nameNoteJoin, otherNameWords, placeKindLine } from "@/lib/data/wording";

// The place page's words (HSA-665): the three kinds of name line, and a show under
// another name. Names are invented.

describe("the line of another name of a place", () => {
  it("says \"Also called\" for a name that no show uses", () => {
    expect(otherNameWords({ shows: 0, firstYear: null, lastYear: null })).toEqual({ before: "Also called", after: null });
  });

  it("says \"Called\" with the year, or the years, of the shows that used it", () => {
    expect(otherNameWords({ shows: 2, firstYear: 1981, lastYear: 1981 })).toEqual({ before: "Called", after: "in 1981" });
    expect(otherNameWords({ shows: 5, firstYear: 1981, lastYear: 1983 })).toEqual({ before: "Called", after: "from 1981 to 1983" });
    // Shows with no year give no year: nothing is invented.
    expect(otherNameWords({ shows: 1, firstYear: null, lastYear: null })).toEqual({ before: "Called", after: null });
  });

  it("joins the note in the curator's words: a comma before a note that goes on, else a full stop", () => {
    expect(nameNoteJoin("after its owner changed")).toBe(", ");
    expect(nameNoteJoin("The hall was sold in 1980.")).toBe(". ");
  });

  it("marks a show under the other name", () => {
    expect(asNameText("The Invented Door")).toBe("as The Invented Door");
  });
});

describe("what a place is and where, beside its name in the search results (HSA-678)", () => {
  it("says a town with its region, and a venue with its town and region", () => {
    expect(placeKindLine("city", [{ name: "XX" }])).toBe("Town, XX");
    expect(placeKindLine("campus", [{ name: "Brookfield" }, { name: "XX" }])).toBe("Venue, Brookfield, XX");
    expect(placeKindLine(null, [])).toBe("Venue");
  });

  it("says a region and a country", () => {
    expect(placeKindLine("region", [{ name: "Testland" }])).toBe("State or region, Testland");
    expect(placeKindLine("country", [])).toBe("Country");
  });
});
