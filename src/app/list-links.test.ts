import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LIST_LINK, MUTED_LIST_LINK } from "@/components/ui/styles";

// Plan log, 2026-12-30, "One design: names and dates in lists are plain links, for now": one
// shared style (`list-link`), so another look is one edit.

const CSS = readFileSync(join(__dirname, "globals.css"), "utf8");

/** The body of the rule or the utility that starts with `head`. */
function bodyOf(head: string): string {
  const start = CSS.indexOf(`${head} {`);
  if (start < 0) throw new Error(`no rule ${head}`);
  return CSS.slice(start + head.length, CSS.indexOf("}", start));
}

describe("a link in a list", () => {
  it("has no underline until hover or keyboard focus", () => {
    const words = bodyOf("@utility list-link").replace(/[;{]/g, " ").split(/\s+/);
    expect(words).toContain("hover:underline");
    expect(words).toContain("focus-visible:underline");
    expect(words).not.toContain("underline");
  });

  it.each([".line-head > h3 > a", ".line-head > [data-place] a", ".line-dates a", ".date-entry > [data-dates] a", ".date-entry > [data-place] a"])("has the one shared style in %s", (rule) => {
    expect(bodyOf(rule)).toMatch(/\blist-link\b/);
    expect(bodyOf(rule)).not.toMatch(/\bunderline\b/);
  });

  it("has the one shared style in the tables of Songs and Places", () => {
    for (const style of [LIST_LINK, MUTED_LIST_LINK]) {
      expect(style.split(" ")).toContain("list-link");
      expect(style.split(" ")).not.toContain("underline");
    }
  });
});
