import { existsSync, readdirSync, readFileSync } from "node:fs";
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

// Every folder under src/lib/data/ is a module, so some row names a path inside it.
const DATA = "src/lib/data/";
const unlisted = (markdown: string) => {
  const named = cataloguePaths(markdown);
  return readdirSync(DATA, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => `${DATA}${entry.name}/`)
    .filter((folder) => !named.some((path) => path.startsWith(folder)));
};

describe("the catalogue in docs/CONVENTIONS.md", () => {
  it("names only paths that exist, and every row has a module and a check", () => {
    expect(missing(conventions)).toEqual([]);
    expect(emptyCells(conventions)).toEqual([]);
  });

  it("has a row for every module folder under src/lib/data/", () => {
    expect(unlisted(conventions)).toEqual([]);
  });
});
