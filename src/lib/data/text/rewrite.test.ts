import { describe, expect, it } from "vitest";
import { replaceWikilinks } from "./rewrite";

describe("replaceWikilinks", () => {
  it("makes a Markdown link when the answer has a path, and plain words when it has none", () => {
    const out = replaceWikilinks("See [[song:A]] and [[song:B]].", (link) =>
      link.target === "A" ? { label: "Song A", path: "/songs/a" } : { label: "B", path: null },
    );
    expect(out).toBe("See [Song A](/songs/a) and B.");
  });
});
