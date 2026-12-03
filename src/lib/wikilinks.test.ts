import { describe, expect, it } from "vitest";
import { findWikilinks } from "@/lib/wikilinks";

describe("wikilinks", () => {
  it("reads dates, typed links and link text", () => {
    const text = "[[1990-11-16]] [[1978-10-14 Late|that night]] [[song:Ripple]] [[band:Some Band]] [[musician:A Person]] [[venue:Hall]] [[guide:field-guide#1980s]]";
    expect(findWikilinks(text)).toEqual([
      { kind: "show", target: "1990-11-16" },
      { kind: "show", target: "1978-10-14 Late" },
      { kind: "work", target: "Ripple" },
      { kind: "band", target: "Some Band" },
      { kind: "person", target: "A Person" },
      { kind: "place", target: "Hall" },
      { kind: "guide", target: "field-guide" },
    ]);
  });
});
