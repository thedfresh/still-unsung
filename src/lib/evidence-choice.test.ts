import { describe, expect, it } from "vitest";
import { choiceOfEvidence, evidenceOf, evidenceWords, type StoredEvidence } from "./evidence-choice";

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

describe("the choice in words for a conflict (HSA-395)", () => {
  it("names the source, recording or contributor and the place", () => {
    expect(evidenceWords({ kind: "own" })).toBe("my own knowledge");
    expect(evidenceWords(choiceOfEvidence({ ...none, sourceId: 3, place: "p. 7" }))).toBe("source 3 (p. 7)");
    expect(evidenceWords(choiceOfEvidence({ ...none, recordingId: 12 }))).toBe("recording 12");
    expect(evidenceWords(choiceOfEvidence({ ...none, ownKnowledge: true, sourceId: 3 }))).toBe("my own knowledge, source 3");
  });
});

describe("the evidence a list page sends for the choice in its bar (HSA-472)", () => {
  it("is the source ID as a number with the trimmed place, as the bar's fields are typed", () => {
    expect(evidenceOf({ kind: "other", type: "source", id: " 7 ", place: " p. 7 " })).toEqual({ evidence: { sourceId: 7, place: "p. 7" } });
    expect(evidenceOf({ kind: "other", type: "recording", id: "12", place: "" })).toEqual({ evidence: { recordingId: 12 } });
  });

  it("asks for a whole number while the ID is incomplete", () => {
    expect(evidenceOf({ kind: "other", type: "source", id: "", place: "" })).toEqual({ error: "Enter the source ID as a whole number." });
    expect(evidenceOf({ kind: "other", type: "contributor", id: "1.5", place: "" })).toEqual({ error: "Enter the contributor ID as a whole number." });
  });
});
