import { describe, expect, it } from "vitest";
import { PREFIX_KIND, findUrls, findWikilinks, kindOfPrefix } from "@/lib/wikilinks";

describe("web addresses in a text", () => {
  it("keeps balanced brackets inside an address", () => {
    expect(findUrls("See https://en.wikipedia.org/wiki/Mike_Wilhelm_(musician).")).toEqual(["https://en.wikipedia.org/wiki/Mike_Wilhelm_(musician)"]);
    expect(findUrls("(see https://example.org/a)")).toEqual(["https://example.org/a"]);
    expect(findUrls("(https://en.wikipedia.org/wiki/X_(y))")).toEqual(["https://en.wikipedia.org/wiki/X_(y)"]);
  });

  it("ends an address where its markdown link ends", () => {
    expect(findUrls("[Site](https://a.example/x): text")).toEqual(["https://a.example/x"]);
    expect(findUrls("**[Site](https://a.example/x)**")).toEqual(["https://a.example/x"]);
    expect(findUrls("[A](https://a.example/1)/[B](https://b.example/2)")).toEqual(["https://a.example/1", "https://b.example/2"]);
    expect(findUrls("[M](https://en.wikipedia.org/wiki/X_(y)), and more")).toEqual(["https://en.wikipedia.org/wiki/X_(y)"]);
  });
});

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

  it("has one table of type names; an unknown name, or one of Object, has no kind", () => {
    expect(kindOfPrefix("album")).toBe("source");
    expect(kindOfPrefix("segment")).toBe("show");
    expect(kindOfPrefix("constructor")).toBeNull();
    expect(kindOfPrefix("recording")).toBeNull();
    expect(Object.keys(PREFIX_KIND).sort()).toEqual(["album", "band", "book", "guide", "musician", "performance", "person", "place", "segment", "song", "source", "venue"]);
  });

  it("reads a segment or performance link as the show of its date", () => {
    expect(findWikilinks("[[segment:1978-10-14/Ripple]] [[performance:1979-01-02 late]] [[segment:not a date]]")).toEqual([
      { kind: "show", target: "1978-10-14" },
      { kind: "show", target: "1979-01-02 late" },
    ]);
  });
});
