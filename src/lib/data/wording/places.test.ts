import { describe, expect, it } from "vitest";
import { asNameText, nameNoteJoin, otherNameWords, placesInsideHeading, yearShowsCaption } from "@/lib/data/wording";

// The place page's words (HSA-665): the three kinds of name line, the heading of the places
// inside, and the year groups. Names are invented.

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

describe("the heading of the places inside", () => {
  it("gives their number and their sort", () => {
    expect(placesInsideHeading(["hall", "club", null])).toBe("3 venues");
    expect(placesInsideHeading(["hall"])).toBe("1 venue");
    expect(placesInsideHeading(["city", "village"])).toBe("2 towns");
    expect(placesInsideHeading(["region"])).toBe("1 region");
    expect(placesInsideHeading(["city", "hall"])).toBe("2 places");
  });
});

describe("a year group of a venue's shows", () => {
  it("names its table by the year", () => {
    expect(yearShowsCaption("1978")).toBe("Shows in 1978");
    expect(yearShowsCaption("Year not known")).toBe("Shows, year not known");
  });
});
