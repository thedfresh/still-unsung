import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Plan log, 2026-12-29: rows in a public list are top aligned. Each cell of the shared show row
// (the shows list, Recent updates, the tapes page) lines up with the first line of its row, at
// every width, and the date cell, a show's time too, never wraps.

const CSS = readFileSync(join(__dirname, "globals.css"), "utf8");

/** The body of one `@utility` in globals.css, its nested variants included. */
function utility(name: string): string {
  const start = CSS.indexOf(`@utility ${name} {`);
  if (start < 0) throw new Error(`no @utility ${name}`);
  let depth = 0;
  for (let i = CSS.indexOf("{", start); i < CSS.length; i += 1) {
    if (CSS[i] === "{") depth += 1;
    if (CSS[i] === "}" && --depth === 0) return CSS.slice(start, i + 1);
  }
  throw new Error(`@utility ${name} has no end`);
}

describe("the shared show row (HSA-666)", () => {
  it("takes its columns from the list, so a wide date keeps the columns in line", () => {
    expect(utility("show-rows")).toContain("max-content");
    expect(utility("show-row")).toContain("grid-template-columns: subgrid");
  });

  it("lines up every cell with the row's first line, at every width", () => {
    for (const name of ["show-row", "row-band", "row-marks", "row-recordings"]) {
      expect(utility(name), name).not.toMatch(/align-items:\s*center/);
    }
    expect(utility("show-row")).toContain("align-items: baseline");
  });

  it("stacks as on a phone until 768 px, so the place never gets a very narrow column", () => {
    for (const name of ["show-rows", "row-place", "row-recordings"]) {
      expect(utility(name), name).toContain("@variant md");
      expect(utility(name), name).not.toContain("@variant sm");
    }
  });

  it("never wraps the date cell", () => {
    expect(utility("row-date")).toContain("white-space: nowrap");
  });
});
