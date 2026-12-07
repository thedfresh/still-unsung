import { describe, expect, it } from "vitest";
import { replaceWikilinks, retargetWikilinks } from "./rewrite";

describe("replaceWikilinks", () => {
  it("makes a Markdown link when the answer has a path, and plain words when it has none", () => {
    const out = replaceWikilinks("See [[song:A]] and [[song:B]].", (link) =>
      link.target === "A" ? { label: "Song A", path: "/songs/a" } : { label: "B", path: null },
    );
    expect(out).toBe("See [Song A](/songs/a) and B.");
  });
});

describe("retargetWikilinks", () => {
  it("changes the name and keeps the prefix, the heading and the link text", () => {
    const out = retargetWikilinks("[[Song: Old#Verse|shown]] [[album:Old]] [[1978-05-23]] [[song:Other]]", (link) => (link.target === "Old" ? "New" : null));
    expect(out).toBe("[[Song: New#Verse|shown]] [[album:New]] [[1978-05-23]] [[song:Other]]");
  });

  it("never writes a name that would break the link", () => {
    expect(retargetWikilinks("[[song:Old]]", () => "A|B")).toBe("[[song:Old]]");
  });
});
