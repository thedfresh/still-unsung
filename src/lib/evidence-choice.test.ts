import { describe, expect, it } from "vitest";
import { choiceOfEvidence, evidenceOf, type StoredEvidence } from "./evidence-choice";

const none: StoredEvidence = { ownKnowledge: false, sourceId: null, recordingId: null, contributorId: null, place: null };

describe("the picker's choice for a stored evidence (HSA-395)", () => {
  it("is own knowledge, or the one source, recording or contributor with its place", () => {
    expect(choiceOfEvidence({ ...none, ownKnowledge: true })).toEqual({ kind: "own" });
    expect(choiceOfEvidence({ ...none, recordingId: 12, place: "1:02" })).toEqual({ kind: "other", type: "recording", id: "12", place: "1:02" });
    expect(choiceOfEvidence({ ...none, sourceId: 3 })).toEqual({ kind: "other", type: "source", id: "3", place: "" });
  });

  it("keeps any other evidence as it is, so the save sends the same evidence", () => {
    const choice = choiceOfEvidence({ ...none, sourceId: 3, contributorId: 4, place: "p. 7" });
    expect(evidenceOf(choice)).toEqual({ evidence: { sourceId: 3, contributorId: 4, place: "p. 7" } });
  });
});
