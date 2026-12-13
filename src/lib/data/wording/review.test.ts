import { describe, expect, it } from "vitest";
import { showIndexTags, type ShowIndexFacts } from "./review";

// HSA-502: a row of the Shows index carries tags only for what differs from the usual show.

const usual: ShowIndexFacts = { dayUnknown: false, dateCertainty: "CONFIRMED", status: "TOOK_PLACE", segmentCount: 12, hidden: false };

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
    [{ segmentCount: 0 }, "no setlist"],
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
