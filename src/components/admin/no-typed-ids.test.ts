import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { sourceFiles } from "@/lib/test-source-files";

// HSA-454: no admin form asks a person to type the number of a record. A record is found by its
// name (a source, a person, a work), a recording by the date of its show, a version in a list.
// The guard reads every .ts and .tsx file of the admin, one line at a time. A numeric box that is
// not a record's ID is allowed by its own label, never by its whole file.

const FOLDERS = ["src/components/admin", "src/app/admin"];

/** The numeric boxes that are not record IDs: a date part, a length, an order, a time. Each entry is one field: the file and the text of its line. */
const NUMERIC_OK: Array<{ file: string; line: string; why: string }> = [
  { file: "src/components/admin/record-editor/controls.tsx", line: "inputMode={inputMode}", why: "the generic text field passes its mode on; each caller is checked on its own line" },
  { file: "src/components/admin/record-editor/controls.tsx", line: "value={date[part]}", why: "the parts of a partial date" },
  { file: "src/components/admin/record-editor/controls.tsx", line: "label={`Year${tag}`}", why: "the year of a date" },
  { file: "src/components/admin/record-editor/controls.tsx", line: "label={`End year${tag}`}", why: "the end year of a date" },
  { file: "src/components/admin/source-editor/source-editor.tsx", line: "Order of content ${index + 1}", why: "the order of a content in its source" },
  { file: "src/components/admin/show-editor/recordings-section.tsx", line: "Length of ${name}, in minutes", why: "the length of a recording" },
  { file: "src/components/admin/show-editor/show-time-fields.tsx", line: 'id="show-time"', why: "the time of a show" },
  { file: "src/components/admin/show-editor/show-time-fields.tsx", line: 'id="show-order"', why: "the order of a show on its date" },
];

interface Found {
  file: string;
  line: number;
  text: string;
}

/** Every line of the admin source that `matches`, except the lines `allowed` lets through. */
function linesWhere(files: string[], matches: (line: string) => boolean, allowed: (file: string, line: string) => boolean = () => false): Found[] {
  return files.flatMap((file) =>
    readFileSync(file, "utf8")
      .split("\n")
      .flatMap((text, index) => (matches(text) && !allowed(file, text) ? [{ file, line: index + 1, text: text.trim().slice(0, 120) }] : [])),
  );
}

/**
 * The words that ask for a record's number: "Source number", "Recording ID", "Show ID", "Note ID",
 * "ID of the record", "the record that ... points at". An outside ID (a link system's value) is
 * text the curator reads from another site, so "outside ID" is allowed.
 */
const ASKS_FOR_AN_ID = new RegExp(
  [
    String.raw`(?<!outside\s)\b(?:source|recording|contributor|person|people|work|place|band|record|version|show|set|segment|note|mention|reference|citation|content|credit|member|entity|page|song)\s+(?:number|ID|id|no\.)(?![a-z])`,
    String.raw`\bID of (?:the |a )?(?:source|recording|person|work|place|band|record|version|show|note)`,
    String.raw`\bnumber of (?:the |a )?(?:source|recording|person|work|place|band|record|version|show|note)\b`,
    "ID as a whole number",
    "Number of the record",
  ].join("|"),
  "i",
);

/** A comment line explains the rule and may name an ID: only code and text a person reads are checked. */
const isComment = (line: string) => /^\s*(?:\/\/|\/\*|\*)/.test(line);

const files = FOLDERS.flatMap(sourceFiles);
const isNumericBox = (line: string) => /inputMode=["{]["']?numeric|type=["']number["']|type:\s*["']number["']/.test(line) || /\binputMode=\{/.test(line);
const okNumeric = (file: string, line: string) => NUMERIC_OK.some((entry) => entry.file === file && line.includes(entry.line));

describe("the admin forms (HSA-454)", () => {
  it("find the files to check, .ts and .tsx", () => {
    expect(files.length).toBeGreaterThan(80);
    expect(files.some((file) => file.endsWith(".ts"))).toBe(true);
    expect(files.some((file) => file.endsWith(".tsx"))).toBe(true);
  });

  it("have no numeric box for a record's ID", () => {
    expect(linesWhere(files, isNumericBox, okNumeric)).toEqual([]);
  });

  it("allow each numeric box by one field, and every allowed field still exists", () => {
    for (const entry of NUMERIC_OK) {
      const text = readFileSync(entry.file, "utf8");
      expect(text.includes(entry.line), `${entry.file}: ${entry.line}`).toBe(true);
    }
  });

  it("have no label or hint that asks for a record's number or ID", () => {
    expect(linesWhere(files, (line) => !isComment(line) && ASKS_FOR_AN_ID.test(line))).toEqual([]);
  });

  it("have no plain text box that holds a record's ID", () => {
    // A text box whose value is an ID field: value={row.sourceId}, value={String(id)}, value={x.personId}.
    const box = /<(?:input|TextField|TextArea)\b[^\n]*\bvalue=\{[^}]*(?:\b\w*Id\b|\bid\b|String\(\w+\.id\))/;
    expect(linesWhere(files, (line) => box.test(line) && !/type=["'](?:checkbox|radio|hidden)["']/.test(line))).toEqual([]);
  });

  it("catch what it is for", () => {
    for (const bad of ["Show ID", "Note ID", "Source number", "Recording ID", "ID of the record", "Number of the record that it points at"]) expect(ASKS_FOR_AN_ID.test(bad), bad).toBe(true);
    for (const fine of ["System of outside ID 1", "Outside ID 2 on this record", "Length in minutes"]) expect(ASKS_FOR_AN_ID.test(fine), fine).toBe(false);
  });
});
