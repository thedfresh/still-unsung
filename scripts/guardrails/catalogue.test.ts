import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { catalogueRows, cataloguePaths } from "./catalogue.mjs";

const conventions = readFileSync("docs/CONVENTIONS.md", "utf8");
const missing = (markdown: string) => cataloguePaths(markdown).filter((path) => !existsSync(path));

// A row needs a decision, a module in a code span, and a check.
const emptyCells = (markdown: string) =>
  catalogueRows(markdown).flatMap((row) => [
    ...(row.decision === "" ? [`decision of "${row.module}"`] : []),
    ...(!/`[^`]+`/.test(row.module) ? [`module of "${row.decision}"`] : []),
    ...(row.check === "" ? [`check of "${row.decision}"`] : []),
  ]);

describe("the catalogue in docs/CONVENTIONS.md", () => {
  it("names only paths that exist, and every row has a module and a check", () => {
    expect(missing(conventions)).toEqual([]);
    expect(emptyCells(conventions)).toEqual([]);
  });
});
