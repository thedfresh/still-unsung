import { describe, expect, it } from "vitest";
import { findUrls, findWikilinks, parseShowDate, readLinks } from "@/lib/wikilinks";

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

  it("links the show of a segment link, and the old performance name", () => {
    expect(findWikilinks("[[segment:1990-11-16/Ripple]] [[performance:1978-10-14 late/Tune]]")).toEqual([
      { kind: "show", target: "1990-11-16" },
      { kind: "show", target: "1978-10-14 late" },
    ]);
  });

  it("skips partial dates, unknown types and single brackets", () => {
    expect(findWikilinks("[[1978-10]] [[1978]] [[album:X]] [[source:y/z]] [[plain]] [1990-11-16]")).toEqual([]);
  });

  it("parses a show date with its label", () => {
    expect(parseShowDate("1978-10-14 Late")).toEqual({ year: 1978, month: 10, day: 14, label: "late" });
    expect(parseShowDate("1978-10")).toBeNull();
  });

  it("reads URLs and drops trailing punctuation", () => {
    expect(findUrls("See https://example.test/a, and (https://example.test/b).")).toEqual(["https://example.test/a", "https://example.test/b"]);
    expect(readLinks("[[song:X]] https://example.test/c")).toEqual({ wikilinks: [{ kind: "work", target: "X" }], urls: ["https://example.test/c"] });
  });
});
