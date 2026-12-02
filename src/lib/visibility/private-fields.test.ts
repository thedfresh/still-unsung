import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isPrivateText } from "@/lib/changes/labels";
import { AGENT_FORBIDDEN_FIELDS } from "@/lib/content-access";
import { AGENT_READ_ONLY_FIELDS, FLAG_GATED_FIELDS, isPrivateField, PRIVATE_FIELDS } from "./private-fields";

/**
 * Every field the schema marks PRIVATE, read straight from the schema text: a doc comment (`///`)
 * that says PRIVATE, then the field line under it. Independent of the content-model parser, so a
 * mark that the parser misses fails here.
 */
function markedInSchema(mark: RegExp): string[] {
  const out: string[] = [];
  let model: string | null = null;
  let docMarked = false;
  for (const line of readFileSync("prisma/schema.prisma", "utf8").split("\n")) {
    const start = /^model (\w+) \{/.exec(line);
    if (start) model = start[1];
    else if (line.startsWith("}")) model = null;
    const doc = /^\s*\/\/\/(.*)$/.exec(line);
    if (doc) {
      if (mark.test(doc[1])) docMarked = true;
      continue;
    }
    const field = /^\s+(\w+)\s+\w/.exec(line);
    if (field && model && docMarked) out.push(`${model}.${field[1]}`);
    if (line.trim() !== "") docMarked = false;
  }
  return out.sort();
}

function listed(fields: Readonly<Record<string, readonly string[]>>): string[] {
  return Object.entries(fields)
    .flatMap(([type, names]) => names.map((name) => `${type}.${name}`))
    .sort();
}

const PUBLIC_DIR = "src/lib/data/public/";
/** The one public reader that selects flag-gated text, with the flag in its `where`. */
const GATED_READER = "show-details-queries.ts";

describe("the private-field list", () => {
  it("holds every field the schema marks PRIVATE (run `npm run db:content-model` after a schema change)", () => {
    const inSchema = markedInSchema(/\bPRIVATE\b/);
    expect(inSchema.length).toBeGreaterThan(0);
    expect(listed(PRIVATE_FIELDS)).toEqual(inSchema);
  });

  it("holds every field the schema marks AGENT-READ-ONLY, and the agent's tools refuse exactly those", () => {
    expect(listed(AGENT_READ_ONLY_FIELDS)).toEqual(markedInSchema(/\bAGENT-READ-ONLY\b/));
    expect(AGENT_FORBIDDEN_FIELDS).toBe(AGENT_READ_ONLY_FIELDS);
  });

  it("marks every private field \"(private)\" in the readout", () => {
    for (const name of listed(PRIVATE_FIELDS)) {
      const [type, field] = name.split(".");
      expect(isPrivateText(type, field, {}), name).toBe(true);
    }
    expect(isPrivateText("Segment", "summary", {})).toBe(false);
    expect(isPrivateField("Work", "shownOtherNames")).toBe(false);
  });

  it("gates only private fields behind a flag", () => {
    for (const name of Object.keys(FLAG_GATED_FIELDS)) {
      const [type, field] = name.split(".");
      expect(isPrivateField(type, field), name).toBe(true);
    }
  });
});

describe("the public read layer", () => {
  const files = readdirSync(PUBLIC_DIR).filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts"));

  it("never selects a private field, and selects flag-gated text in one reader only", () => {
    // The check reads field names, not types: `wording` stands for every private `wording`.
    const fields = new Set(listed(PRIVATE_FIELDS).map((name) => name.split(".")[1]));
    const gated = new Set(Object.keys(FLAG_GATED_FIELDS).map((name) => name.split(".")[1]));
    const found: string[] = [];
    for (const file of files) {
      const text = readFileSync(PUBLIC_DIR + file, "utf8");
      for (const field of fields) {
        // A Prisma select (`field: true`) or a quoted SQL column (`"field"`).
        if (!new RegExp(`\\b${field}: true\\b|"${field}"`).test(text)) continue;
        if (!(file === GATED_READER && gated.has(field))) found.push(`${file}: ${field}`);
      }
    }
    expect(found).toEqual([]);
  });

  it("finds the gated reader's selects, so the check above reads the right files", () => {
    const text = readFileSync(PUBLIC_DIR + GATED_READER, "utf8");
    expect(text).toMatch(/\bwordsAsHeard: true\b/);
    expect(text).toMatch(/\bwording: true\b/);
  });
});
