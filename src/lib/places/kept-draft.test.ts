import { describe, expect, it } from "vitest";
import { keptPlaceDraft } from "./kept-draft";

const oldName = { key: "name-1", id: 1, rev: 1, removed: false, name: "Old Hall", position: 1 };

describe("keptPlaceDraft", () => {
  it("fills the notes and citations that a draft kept before they existed lacks, in the base and the work", () => {
    const kept = { v: 1, rev: 3, evidence: { ownKnowledge: true }, base: { names: [oldName] }, work: { names: [oldName, { ...oldName, key: "name-2", id: 2 }] } };
    type Filled = { rev: number; base: { names: Array<{ notes: unknown[]; citations: unknown[] }> }; work: { names: Array<{ notes: unknown[]; citations: unknown[] }> } };
    const filled = keptPlaceDraft(kept) as Filled;
    expect(filled.base.names.map((n) => [n.notes, n.citations])).toEqual([[[], []]]);
    expect(filled.work.names.map((n) => [n.notes, n.citations])).toEqual([[[], []], [[], []]]);
    expect(filled.rev).toBe(3);
    // The old draft is not changed.
    expect(kept.work.names[0]).not.toHaveProperty("notes");
  });

  it("keeps the notes and citations a name has", () => {
    const note = { key: "note-1", id: 5, body: "x" };
    const kept = { v: 1, rev: 1, evidence: {}, base: { names: [{ ...oldName, notes: [note], citations: [] }] }, work: { names: [{ ...oldName, notes: [note], citations: [] }] } };
    expect((keptPlaceDraft(kept) as typeof kept).work.names[0].notes).toEqual([note]);
  });

  it("returns what is not a kept draft as it came", () => {
    expect(keptPlaceDraft(null)).toBeNull();
    expect(keptPlaceDraft(undefined)).toBeUndefined();
    expect(keptPlaceDraft("text")).toBe("text");
    expect(keptPlaceDraft({ v: 1 })).toEqual({ v: 1 });
  });
});
