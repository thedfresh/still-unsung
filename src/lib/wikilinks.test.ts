import { describe, expect, it } from "vitest";
import { findWikilinks } from "@/lib/wikilinks";

describe("wikilinks", () => {
  it("reads dates, typed links and link text", () => {
    const text = "[[1990-11-16]] [[1978-10-14 Late|that night]] [[song:Ripple]] [[band:Some Band]] [[musician:A Person]] [[venue:Hall]] [[guide:field-guide#1980s]] [[person:B Person]] [[place:Hall]] [[album:An Album]] [[book:A Book]] [[source:A Source]]";
    expect(findWikilinks(text)).toEqual([
      { kind: "show", target: "1990-11-16" },
      { kind: "show", target: "1978-10-14 Late" },
      { kind: "work", target: "Ripple" },
      { kind: "band", target: "Some Band" },
      { kind: "person", target: "A Person" },
      { kind: "place", target: "Hall" },
      { kind: "guide", target: "field-guide" },
      { kind: "person", target: "B Person" },
      { kind: "place", target: "Hall" },
      { kind: "source", target: "An Album" },
      { kind: "source", target: "A Book" },
      { kind: "source", target: "A Source" },
    ]);
  });
});
