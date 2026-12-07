import { describe, expect, it } from "vitest";
import { parseEdits, parseEvidence } from "@/lib/validation/content";

function problems(input: unknown): Record<string, string[]> {
  try {
    parseEdits(input);
  } catch (err) {
    return (err as { fields?: Record<string, string[]> }).fields ?? {};
  }
  throw new Error("expected invalid_input");
}

describe("parseEdits", () => {
  it("accepts every certainty but UNKNOWN, and says why in plain words (HSA-411)", () => {
    const edit = (placeCertainty: string) => [{ op: "update", type: "Show", id: 1, rev: 1, fields: { placeCertainty } }];
    for (const value of ["CONFIRMED", "PROBABLE", "POSSIBLE"]) expect(parseEdits(edit(value))[0].fields).toEqual({ placeCertainty: value });
    expect(JSON.stringify(problems(edit("UNKNOWN")))).toContain("cannot be of unknown certainty");
  });

  it("accepts a segment summary up to 300 characters and the recording-played delivery", () => {
    const fields = { setId: 1, sortKey: "a", delivery: "RECORDING_PLAYED", summary: "x".repeat(300) };
    expect(parseEdits([{ op: "create", type: "Segment", fields }])[0].fields).toMatchObject({ delivery: "RECORDING_PLAYED" });
    expect(problems([{ op: "create", type: "Segment", fields: { ...fields, summary: "x".repeat(301) } }])).toHaveProperty(["edits.0.fields.summary"]);
  });

  it("lets a new person leave out the key, but not the name (item 152)", () => {
    expect(parseEdits([{ op: "create", type: "Person", fields: { name: "Gus Smith" } }])[0].fields).toEqual({ name: "Gus Smith" });
    expect(problems([{ op: "create", type: "Person", fields: { name: "  " } }])).toHaveProperty(["edits.0.fields.name"]);
  });
});

describe("parseEvidence", () => {
  it("needs exactly one kind of evidence", () => {
    expect(parseEvidence({ sourceId: 3, place: "p. 4" })).toEqual({ sourceId: 3, place: "p. 4" });
    expect(parseEvidence({ ownKnowledge: true })).toEqual({ ownKnowledge: true });
    expect(() => parseEvidence({})).toThrow();
    expect(() => parseEvidence({ ownKnowledge: true, sourceId: 3 })).toThrow();
    expect(() => parseEvidence({ sourceId: 3, extra: 1 })).toThrow();
  });
});
