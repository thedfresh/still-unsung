import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// HSA-454: no admin form asks a person to type the number of a record. A record is found by its
// name (a source, a person, a work), a recording by the date of its show, a version in a list.

const FOLDERS = ["src/components/admin", "src/app/admin"];

/** The numeric boxes that are not record IDs: a date part, a length, an order, a time. Each entry is a file. */
const NUMERIC_OK = new Set([
  "src/components/admin/record-editor/controls.tsx", // the parts of a partial date
  "src/components/admin/source-editor/source-editor.tsx", // the order of a content
  "src/components/admin/show-editor/recordings-section.tsx", // the length in minutes
  "src/components/admin/show-editor/show-time-fields.tsx", // the time and the order on a date
]);

function sourceFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && /\.tsx$/.test(entry.name) && !/\.test\.tsx$/.test(entry.name))
    .map((entry) => path.join(entry.parentPath, entry.name).split(path.sep).join("/"));
}

/** The words that ask for a record's number: "Source number", "Recording ID", "the record that ... points at". */
const ASKS_FOR_AN_ID = /\b(?:source|recording|contributor|person|work|place|band|record|version)\s+(?:number|ID)\b|ID as a whole number|Number of the record/i;

describe("the admin forms (HSA-454)", () => {
  const files = FOLDERS.flatMap(sourceFiles);

  it("find the files to check", () => {
    expect(files.length).toBeGreaterThan(50);
  });

  it("have no numeric box for a record's ID", () => {
    const found = files.filter((file) => !NUMERIC_OK.has(file) && /inputMode=["']numeric["']|type=["']number["']/.test(readFileSync(file, "utf8")));
    expect(found).toEqual([]);
  });

  it("have no label that asks for a record's number or ID", () => {
    const found = files.filter((file) => ASKS_FOR_AN_ID.test(readFileSync(file, "utf8")));
    expect(found).toEqual([]);
  });
});
