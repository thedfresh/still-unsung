import { describe, expect, it } from "vitest";
import { replaceWikilinks, wikilinksOf } from "./rewrite";

describe("wikilinksOf", () => {
  it("reads a date, a prefixed link, link text and a heading", () => {
    const links = wikilinksOf("[[1990-11-16]] [[song:Ripple|that song]] [[guide:field-guide#1980s]]");
    expect(links.map((l) => [l.prefix, l.target, l.text])).toEqual([
      [null, "1990-11-16", null],
      ["song", "Ripple", "that song"],
      ["guide", "field-guide", null],
    ]);
  });
});

describe("replaceWikilinks", () => {
  it("makes a Markdown link when the answer has a path, and plain words when it has none", () => {
    const out = replaceWikilinks("See [[song:A]] and [[song:B]].", (link) =>
      link.target === "A" ? { label: "Song A", path: "/songs/a" } : { label: "B", path: null },
    );
    expect(out).toBe("See [Song A](/songs/a) and B.");
  });

  it("uses the author's link text and keeps the words when the answer is null", () => {
    expect(replaceWikilinks("[[song:A|my words]] [[album:Z]]", (l) => (l.prefix === "song" ? { label: "A", path: "/songs/a" } : null))).toBe(
      "[my words](/songs/a) Z",
    );
  });

  it("escapes brackets in a label and leaves other Markdown alone", () => {
    expect(replaceWikilinks("[x](https://example.test) [[band:A]]", () => ({ label: "A [live]", path: "/bands/a" }))).toBe(
      "[x](https://example.test) [A \\[live\\]](/bands/a)",
    );
  });
});
