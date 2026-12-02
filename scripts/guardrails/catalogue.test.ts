import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { catalogueRows, cataloguePaths } from "./catalogue.mjs";

const conventions = readFileSync("docs/CONVENTIONS.md", "utf8");
const missing = (markdown: string) => cataloguePaths(markdown).filter((path) => !existsSync(path));

describe("the catalogue in docs/CONVENTIONS.md", () => {
  it("names only paths that exist, and every row has a module and a check", () => {
    expect(missing(conventions)).toEqual([]);
    for (const row of catalogueRows(conventions)) {
      expect(row.decision, "decision").not.toBe("");
      expect(row.module, `module of "${row.decision}"`).toMatch(/`[^`]+`/);
      expect(row.check, `check of "${row.decision}"`).not.toBe("");
    }
  });

  it("fails on a planted missing path", () => {
    const planted = conventions.replace(
      /(\| *Decision *\| *Module *\| *Check *\|\n\|[-| ]+\|\n)/,
      "$1| Planted | `src/lib/planted-missing.ts` | `src/lib/planted-missing.test.ts` |\n",
    );
    expect(planted).not.toBe(conventions);
    expect(missing(planted)).toEqual(["src/lib/planted-missing.ts", "src/lib/planted-missing.test.ts"]);
  });

  it("refuses a document without the catalogue section", () => {
    expect(() => catalogueRows("# Engineering conventions\n")).toThrow(/Catalogue of shared modules/);
  });
});
