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

// A row says which decision, never how it works. The document is read by every agent run, and long
// rows once made it more than twice as long in two weeks.
const MAX_DECISION_WORDS = 45;
const MAX_ROW_WORDS = 70;
const words = (text: string) => text.split(/\s+/).filter(Boolean).length;
const tooLong = (markdown: string) =>
  catalogueRows(markdown)
    .filter(
      ({ decision, module, check }) =>
        words(decision) > MAX_DECISION_WORDS ||
        words(`${decision} ${module} ${check}`) > MAX_ROW_WORDS,
    )
    .map((row) => row.decision.slice(0, 60));

describe("the catalogue in docs/CONVENTIONS.md", () => {
  it("names only paths that exist, and every row has a module and a check", () => {
    expect(missing(conventions)).toEqual([]);
    expect(emptyCells(conventions)).toEqual([]);
  });

  it("has a row for every module folder under src/lib/data/", () => {
    expect(unlisted(conventions)).toEqual([]);
  });

  it("keeps every row short", () => {
    expect(tooLong(conventions)).toEqual([]);
  });

  it("refuses a long decision and a long row", () => {
    const table = (decision: string, check: string) =>
      `## Catalogue of shared modules\n\n| Decision | Module | Check |\n|---|---|---|\n| ${decision} | \`a/b.ts\` | ${check} |\n`;
    const text = (count: number) => Array(count).fill("word").join(" ");
    expect(tooLong(table(text(45), "lint"))).toEqual([]);
    expect(tooLong(table(text(46), "lint"))).toHaveLength(1);
    expect(tooLong(table(text(10), text(60)))).toHaveLength(1);
  });
});
