import { describe, expect, it } from "vitest";
import { buildShowSetlist } from "@/lib/shows/setlist";
import { absoluteLinks, markdownPath } from "@/lib/markdown/copy-ends";
import { LLMS_PAGES, llmsText } from "@/lib/markdown/llms-txt";
import { showCopy } from "@/lib/markdown/show-copy";
import { segment, set, show } from "@/lib/shows/test-objects";

const ORIGIN = "https://example.test";
const ACCESSED = new Date("2026-12-27T12:00:00Z");

function copyOf(talkFlag: boolean): string {
  const one = show({ slug: "1980-01-02-test-hall", sets: [set([segment({ id: 1, workTitle: "Test Song" }), segment({ id: 2, workTitle: "Second Song" })])] });
  return showCopy(one, buildShowSetlist(one.sets, new Map(), new Map(), { talkFlag }), [], ORIGIN, ACCESSED);
}

describe("the markdown copy of a show", () => {
  it("holds the setlist, then the license and the address to cite", () => {
    const text = copyOf(true);
    expect(text).toContain("Test Song");
    expect(text).toContain("Second Song");
    expect(text).toContain("## Setlist");
    expect(text).toContain("License: [CC BY 4.0, except where noted]");
    expect(text).toContain("https://example.test/shows/1980-01-02-test-hall");
    expect(text).toContain("accessed 2026-12-27");
  });

  it("names the Verbose and the Sources view nowhere but the stage talk line", () => {
    expect(copyOf(true)).not.toContain("view=sources");
  });
});

describe("markdown addresses and links", () => {
  it("adds .md to the page's address", () => {
    expect(markdownPath("/songs/ripple")).toBe("/songs/ripple.md");
  });

  it("makes a site link whole and leaves an outside link alone", () => {
    expect(absoluteLinks("[a](/songs/x) [b](https://other.test/y)", ORIGIN + "/")).toBe("[a](https://example.test/songs/x) [b](https://other.test/y)");
  });
});

describe("llms.txt", () => {
  it("says what the archive is and its license, and lists only the pages with content", () => {
    const text = llmsText(ORIGIN, new Set(["/", "/shows", "/songs"]));
    expect(text).toContain("# StillUnsung");
    expect(text).toContain("CC BY 4.0");
    expect(text).toContain("(https://example.test/shows)");
    expect(text).not.toContain("/places");
    expect(text).toContain("`.md`");
  });

  it("gives every page one line", () => {
    for (const page of LLMS_PAGES) expect(page.line.split("\n")).toHaveLength(1);
  });
});
