import { describe, expect, it } from "vitest";
import { entryCreateEdits, entryDeleteEdits, entryUpdateEdits } from "./lineup-entry-edits";

describe("the shared lineup entry edits", () => {
  it("creates a new entry and hangs its instruments from the entry's ref", () => {
    expect(entryCreateEdits("lu-new1", { showId: 4, personId: 9 }, [{ instrumentId: 2, id: null }])).toEqual([
      { op: "create", type: "LineupEntry", ref: "lu-new1", fields: { showId: 4, personId: 9 } },
      { op: "create", type: "LineupInstrument", fields: { lineupEntryId: { ref: "lu-new1" }, instrumentId: 2 } },
    ]);
  });

  it("updates only the changed columns and the instruments that differ", () => {
    const base = [{ instrumentId: 1, id: 50 }, { instrumentId: 2, id: 51 }];
    const draft = [{ instrumentId: 2, id: 51 }, { instrumentId: 3, id: null }];
    expect(entryUpdateEdits(5, 2, { sings: true }, base, draft)).toEqual([
      { op: "update", type: "LineupEntry", id: 5, rev: 2, fields: { sings: true } },
      { op: "create", type: "LineupInstrument", fields: { lineupEntryId: 5, instrumentId: 3 } },
      { op: "delete", type: "LineupInstrument", id: 50 },
    ]);
  });

  it("sends no update when no column changed", () => {
    expect(entryUpdateEdits(5, 2, {}, [], [])).toEqual([]);
  });

  it("deletes the instruments first, then the entry with its version", () => {
    expect(entryDeleteEdits(5, 2, [{ instrumentId: 1, id: 50 }])).toEqual([
      { op: "delete", type: "LineupInstrument", id: 50 },
      { op: "delete", type: "LineupEntry", id: 5, rev: 2 },
    ]);
  });
});
