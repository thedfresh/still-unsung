import { describe, expect, it } from "vitest";
import type { Tx } from "@/lib/data/changes/rows";
import { relabelEdits } from "./lyrics";

// Invented work "Test Song": a fake transaction that answers the one read `relabelEdits` makes.

function tx(passages: Array<{ id: number; label: string; role: string | null }>, places: number[]): Tx {
  const work = { displayVersionId: 20, passages: passages.map((p) => ({ ...p, rev: 1 })), displayVersion: { passages: places.map((passageId) => ({ passageId })) } };
  return { work: { findUnique: async () => work } } as unknown as Tx;
}

describe("relabelEdits", () => {
  it("builds one update for each label that changes", async () => {
    const edits = await relabelEdits(tx([{ id: 1, label: "verse 2", role: "VERSE" }], [1]), 10);
    expect(edits).toEqual([{ op: "update", type: "Passage", id: 1, rev: 1, fields: { label: "verse 1" } }]);
  });

  it("refuses a label that a passage not sung in the standard version holds, ignoring case", async () => {
    const passages = [{ id: 1, label: "verse 2", role: "VERSE" }, { id: 2, label: "Verse 1 ", role: null }];
    await expect(relabelEdits(tx(passages, [1]), 10)).rejects.toMatchObject({
      code: "invalid_input",
      message: "verse 1 is still the label of a passage not sung in the standard version. Delete that passage or give it another label.",
    });
  });
});
