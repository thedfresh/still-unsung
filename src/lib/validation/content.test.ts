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
  it("accepts a new show with a partial date", () => {
    const [edit] = parseEdits([{ op: "create", type: "Show", fields: { dateYear: 1978, dateMonth: 5 } }]);
    expect(edit.fields).toEqual({ dateYear: 1978, dateMonth: 5 });
  });

  it("checks each type's own required fields and enums", () => {
    expect(problems([{ op: "create", type: "Set", fields: { position: 1 } }])).toHaveProperty(["edits.0.fields.showId"]);
    expect(problems([{ op: "create", type: "Show", fields: { dateCertainty: "MAYBE" } }])).toHaveProperty(["edits.0.fields.dateCertainty"]);
    expect(problems([{ op: "create", type: "Show", fields: { dateMonth: 13 } }])).toHaveProperty(["edits.0.fields.dateMonth"]);
  });

  it("refuses types an agent may not write, and says why", () => {
    expect(problems([{ op: "update", type: "SetType", id: 1, rev: 1, fields: { name: "x" } }])["edits.0.type"][0]).toContain("Ask the user");
    expect(problems([{ op: "delete", type: "SetType", id: 1, rev: 1 }])["edits.0.type"][0]).toContain("Ask the user");
    for (const type of ["User", "Changeset", "AgentToken", "Entity", "Nope"]) {
      expect(problems([{ op: "create", type, fields: {} }])).toHaveProperty(["edits.0.type"]);
    }
  });

  it("checks a delete: it needs the version, and no fields", () => {
    expect(parseEdits([{ op: "delete", type: "Citation", id: 4, rev: 2 }])).toEqual([{ op: "delete", type: "Citation", id: 4, rev: 2, fields: {} }]);
    expect(problems([{ op: "delete", type: "Citation", id: 4 }])).toHaveProperty(["edits.0.rev"]);
    expect(problems([{ op: "delete", type: "Citation", id: 4, rev: 2, fields: {} }])).toHaveProperty(["edits.0"]);
    expect(problems([{ op: "delete", type: "User", id: 4, rev: 2 }])).toHaveProperty(["edits.0.type"]);
    expect(problems([{ op: "delete", type: "NoteAttachment", id: 4, rev: 2 }])).toHaveProperty(["edits.0.rev"]);
    expect(parseEdits([{ op: "delete", type: "NoteAttachment", id: 4 }])[0].rev).toBeUndefined();
  });

  it("refuses a record that is deleted twice, or changed and deleted", () => {
    const twice = [{ op: "delete", type: "Citation", id: 4, rev: 2 }, { op: "delete", type: "Citation", id: 4, rev: 2 }];
    expect(problems(twice)).toHaveProperty(["edits.1.id"]);
    const both = [{ op: "update", type: "Citation", id: 4, rev: 2, fields: { place: "x" } }, { op: "delete", type: "Citation", id: 4, rev: 2 }];
    expect(problems(both)).toHaveProperty(["edits.1.id"]);
  });

  it("refuses fields the server owns", () => {
    for (const field of ["id", "rev", "createdAt", "updatedAt", "legacyId"]) {
      expect(problems([{ op: "create", type: "Show", fields: { [field]: 1 } }])).toHaveProperty(["edits.0.fields"]);
    }
  });

  it("needs the version for a change, and at least one field", () => {
    expect(problems([{ op: "update", type: "Show", id: 1, fields: { timeLabel: "x" } }])).toHaveProperty(["edits.0.rev"]);
    expect(problems([{ op: "update", type: "Show", id: 1, rev: 1, fields: {} }])).toHaveProperty(["edits.0.fields"]);
  });

  it("lets a lineup entry be marked probable, as a reported guest is (item 129)", () => {
    expect(parseEdits([{ op: "update", type: "LineupEntry", id: 1, rev: 1, fields: { certainty: "PROBABLE" } }])[0].fields.certainty).toBe("PROBABLE");
    expect(problems([{ op: "update", type: "LineupEntry", id: 1, rev: 1, fields: { certainty: "MAYBE" } }])).toHaveProperty(["edits.0.fields.certainty"]);
  });

  it("lets an optional field be cleared but not a required one", () => {
    expect(parseEdits([{ op: "update", type: "Show", id: 1, rev: 1, fields: { timeLabel: null } }])[0].fields.timeLabel).toBeNull();
    expect(problems([{ op: "update", type: "Set", id: 1, rev: 1, fields: { position: null } }])).toHaveProperty(["edits.0.fields.position"]);
  });

  it("checks that a ref names an earlier new record of the right type", () => {
    const ok = [
      { op: "create", type: "Show", ref: "s", fields: {} },
      { op: "create", type: "Set", fields: { showId: { ref: "s" }, position: 1, setTypeId: 1 } },
    ];
    expect(parseEdits(ok)).toHaveLength(2);
    expect(problems([ok[1], ok[0]])).toHaveProperty(["edits.0.fields.showId"]);
    expect(problems([{ op: "create", type: "Place", ref: "p", fields: {} }, ok[1].fields.showId && { ...ok[1], fields: { ...ok[1].fields, showId: { ref: "p" } } }])).toHaveProperty(["edits.1.fields.showId"]);
  });

  it("lets a field that points at the shared record ID take a ref to any new shared record", () => {
    const create = [
      { op: "create", type: "Source", ref: "jor", fields: { key: "jor", title: "A source", otherNames: [] } },
      { op: "create", type: "Source", ref: "other", fields: { key: "other", title: "Another", otherNames: [] } },
      { op: "create", type: "Reference", fields: { fromId: { ref: "jor" }, toId: { ref: "other" }, referenceKindId: 1 } },
    ];
    expect(parseEdits(create)).toHaveLength(3);
    // A ref to a type with no entities row, or to the wrong type for a typed pointer, is still refused.
    expect(problems([{ op: "create", type: "Place", ref: "p", fields: {} }, { ...create[2], fields: { ...create[2].fields, referenceKindId: { ref: "p" } } }])).toHaveProperty([
      "edits.1.fields.referenceKindId",
    ]);
  });

  it("reads date and time columns", () => {
    const [edit] = parseEdits([{ op: "create", type: "Show", fields: { scheduledTime: "20:30" } }]);
    expect(edit.fields.scheduledTime).toEqual(new Date("1970-01-01T20:30:00.000Z"));
    expect(problems([{ op: "create", type: "Show", fields: { scheduledTime: "25:99" } }])).toHaveProperty(["edits.0.fields.scheduledTime"]);
  });

  it("accepts a segment summary up to 300 characters and the recording-played delivery", () => {
    const fields = { setId: 1, sortKey: "a", delivery: "RECORDING_PLAYED", summary: "x".repeat(300) };
    expect(parseEdits([{ op: "create", type: "Segment", fields }])[0].fields).toMatchObject({ delivery: "RECORDING_PLAYED" });
    expect(problems([{ op: "create", type: "Segment", fields: { ...fields, summary: "x".repeat(301) } }])).toHaveProperty(["edits.0.fields.summary"]);
  });

  it("refuses Segment.parentId with a plain message", () => {
    const found = problems([{ op: "create", type: "Segment", fields: { setId: 1, sortKey: "a", parentId: 5 } }]);
    expect(found["edits.0.fields.parentId"]).toEqual(["The tools never set Segment.parentId. A segment cannot be nested."]);
  });

  it("refuses a Json field and an empty list", () => {
    expect(problems([{ op: "create", type: "Source", fields: { zoteroData: {} } }])).toBeTruthy();
    expect(problems([])).toHaveProperty(["edits"]);
  });

  it("creates a source with only a title and a key, and never sets the Zotero fields", () => {
    const [edit] = parseEdits([{ op: "create", type: "Source", fields: { title: "An interview", key: "an-interview", sourceKindId: 3, otherNames: ["x"] } }]);
    expect(edit.fields).toMatchObject({ title: "An interview", key: "an-interview" });
    for (const name of ["zoteroKey", "zoteroData", "syncedAt", "extractedText"]) {
      const fields = { title: "t", key: "k", [name]: name === "zoteroData" ? {} : "x" };
      expect(problems([{ op: "create", type: "Source", fields }])).toHaveProperty([`edits.0.fields.${name}`]);
      expect(problems([{ op: "update", type: "Source", id: 1, rev: 1, fields: { [name]: null } }])).toHaveProperty([`edits.0.fields.${name}`]);
    }
  });

  it("refuses the private legacy archive of a show on create and update (item 120)", () => {
    const create = problems([{ op: "create", type: "Show", fields: { dateYear: 1978, legacyData: { rawData: "x" } } }]);
    expect(create["edits.0.fields.legacyData"][0]).toContain("Only the legacy import sets it");
    expect(problems([{ op: "update", type: "Show", id: 1, rev: 1, fields: { legacyData: null } }])).toHaveProperty(["edits.0.fields.legacyData"]);
  });

  it("refuses an empty or blank source title and a key that is not a short key", () => {
    for (const title of ["", "   "]) {
      expect(problems([{ op: "create", type: "Source", fields: { title, key: "k" } }])).toHaveProperty(["edits.0.fields.title"]);
    }
    for (const key of ["", " ", "Has Caps", "a b", "under_score"]) {
      expect(problems([{ op: "create", type: "Source", fields: { title: "t", key } }])).toHaveProperty(["edits.0.fields.key"]);
      expect(problems([{ op: "update", type: "Source", id: 1, rev: 1, fields: { key } }])).toHaveProperty(["edits.0.fields.key"]);
    }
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
