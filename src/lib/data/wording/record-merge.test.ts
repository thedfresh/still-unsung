import { describe, expect, it } from "vitest";
import { isUpdatable } from "@/lib/content-access";
import { referrersOf } from "@/lib/data/compound/referrers";
import { DELETE_WITH_PARTS_TYPES } from "@/lib/data/compound/record-uses";
import { evidenceWords, hasMoveWords, linksWords, moveCounts, movesWords, selfLinkWord } from "./record-merge";

describe("how a merge reads (HSA-403)", () => {
  it("has words for every kind of record that can move in a merge of the five types", () => {
    for (const type of DELETE_WITH_PARTS_TYPES) {
      for (const [model] of referrersOf(type)) {
        // The evidence of a saved change moves too, and has its own line in the review (`evidenceWords`).
        if (model === "Changeset") continue;
        expect(hasMoveWords(model), `${type}: ${model}${isUpdatable(model) ? "" : " (moved by the save)"}`).toBe(true);
      }
    }
  });

  it("counts what moves by kind", () => {
    expect(moveCounts([{ type: "Segment" }, { type: "Segment" }, { type: "Citation" }, { type: "NoteAttachment" }])).toEqual(["2 rows", "1 citation", "1 note"]);
    expect(movesWords(["2 rows"])).toBe("These move, in the same save: 2 rows.");
    expect(movesWords([])).toBe("Nothing is attached to it, so nothing moves.");
  });

  it("says that the evidence moves, and which links go", () => {
    expect(evidenceWords('person "Test Person"', 1)).toBe('1 saved change now names the person "Test Person" as its evidence. One Undo points it back.');
    expect(evidenceWords('person "Test Person"', 2)).toBe('2 saved changes now name the person "Test Person" as their evidence. One Undo points them back.');
    expect(selfLinkWord("SuitePart", "Suite", "Part")).toBe('the link between "Suite" and its part "Part" goes');
    expect(linksWords(["the link goes"])).toBe("A record cannot be linked to itself, so the link goes.");
  });
});
