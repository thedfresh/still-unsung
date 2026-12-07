import { globSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// HSA-310, item 148: a set is a flat list. The show editor keeps no code for a segment inside
// another: no parent key, no depth, no nest or container action.

const EDITOR_FILES = [
  "src/lib/shows/draft*.ts",
  "src/lib/shows/edit-*.ts",
  "src/components/admin/show-editor/*.{ts,tsx}",
  "src/lib/data/shows/edit.ts",
  "src/lib/data/changes/placement.ts",
];

const CONTAINER_WORDS = /parentKey|parentId|depth|nest|container/i;
// A CSS container query (the editor's columns follow its own pane, HSA-439) is layout, not a set container.
const CSS_CONTAINER_QUERY = /@container|container quer(?:y|ies)/gi;

describe("the show editor (HSA-310)", () => {
  it("keeps no container code: no parent, depth, nesting or container in the editor", () => {
    const files = EDITOR_FILES.flatMap((pattern) => globSync(pattern)).filter((file) => !file.endsWith(".test.ts"));
    expect(files.length).toBeGreaterThan(20);
    const found = files.flatMap((file) =>
      readFileSync(file, "utf8")
        .split("\n")
        .flatMap((line, index) => (CONTAINER_WORDS.test(line.replace(CSS_CONTAINER_QUERY, "")) ? [`${file}:${index + 1}: ${line.trim()}`] : [])),
    );
    expect(found).toEqual([]);
  });
});
