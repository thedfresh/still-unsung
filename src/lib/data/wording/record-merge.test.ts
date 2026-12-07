import { describe, expect, it } from "vitest";
import { isUpdatable } from "@/lib/content-access";
import { referrersOf } from "@/lib/data/compound/referrers";
import { DELETE_WITH_PARTS_TYPES } from "@/lib/data/compound/record-uses";
import { hasMoveWords, mergeEvidenceWords, moveCounts, movesWords } from "./record-merge";

describe("how a merge reads (HSA-403)", () => {
  it("has words for every kind of record that can move in a merge of the five types", () => {
    for (const type of DELETE_WITH_PARTS_TYPES) {
      for (const [model] of referrersOf(type)) {
        // The change history never moves: a merge that would move it is refused.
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

  it("says why a record that is evidence stays, and what to do instead", () => {
    expect(mergeEvidenceWords('person "Test Person"', 2)).toBe(
      'The person "Test Person" cannot be merged away: 2 saved changes name it as evidence, and the change history is never edited. Keep it instead: open the other record and merge that one into it.',
    );
  });
});
