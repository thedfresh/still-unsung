import { describe, expect, it } from "vitest";
import { segmentCountWords, showIndexTags, type ShowIndexFacts } from "./review";

// HSA-502: a row of the Shows index carries tags only for what differs from the usual show.
// HSA-530: "no setlist" is the Segments column, not a tag.

const usual: ShowIndexFacts = { dayUnknown: false, dateCertainty: "CONFIRMED", status: "TOOK_PLACE", hidden: false };

describe("showIndexTags", () => {
  it("gives a usual show no tag", () => {
    expect(showIndexTags(usual)).toEqual([]);
  });

  it.each([
    [{ dayUnknown: true }, "day not known"],
    [{ dateCertainty: "POSSIBLE" }, "possible"],
    [{ dateCertainty: "PROBABLE" }, "probable"],
    [{ dateCertainty: "UNKNOWN" }, "not known"],
    [{ status: "CANCELED" }, "canceled"],
  ])("tags %o as a doubt: %s", (over, word) => {
    expect(showIndexTags({ ...usual, ...over })).toEqual([{ word, tone: "doubt" }]);
  });

  it("tags a show the public cannot see as not public, last", () => {
    expect(showIndexTags({ ...usual, dayUnknown: true, hidden: true })).toEqual([
      { word: "day not known", tone: "doubt" },
      { word: "not public", tone: "notpublic" },
    ]);
  });
});

describe("segmentCountWords", () => {
  it("gives the number of segments, or \"no setlist\" for none", () => {
    expect(segmentCountWords(16)).toBe("16");
    expect(segmentCountWords(0)).toBe("no setlist");
  });
});
