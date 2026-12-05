import { describe, expect, it } from "vitest";
import model from "@/lib/content-model.json";
import { aspectRefusal } from "./aspects";
import { citationChanges, citationCount, citationLine, citedByLabel, citedByOfEvidence, CITED_FACTS, factWords, type PanelCitation } from "./cite";

// Invented data only.

const KIND = { show: "SHOW", set: "SET", segment: "SEGMENT" } as const;

describe("citing one fact", () => {
  it("offers only stored aspects, each on a kind of record it may cite, each with words", () => {
    for (const [record, aspects] of Object.entries(CITED_FACTS)) {
      for (const aspect of aspects) {
        expect(model.enums.CitationAspect).toContain(aspect);
        expect(aspectRefusal(aspect, KIND[record as keyof typeof KIND])).toBeNull();
        expect(factWords(aspect)).not.toMatch(/_/);
      }
    }
  });

  it("takes the draft's evidence as the support, with its place, and refuses own knowledge", () => {
    expect(citedByOfEvidence({ kind: "own" }, null)).toHaveProperty("error");
    expect(citedByOfEvidence({ kind: "recent", evidence: { sourceId: 3, place: "p. 2" } }, 'source "Test Flyer", at p. 2')).toEqual({
      by: { sourceId: 3, recordingId: null, contributorId: null, label: 'source "Test Flyer", at p. 2' },
      place: "p. 2",
    });
    expect(citedByOfEvidence({ kind: "other", type: "recording", id: " 12 ", place: " 1:02 " }, null)).toEqual({
      by: { sourceId: null, recordingId: 12, contributorId: null, label: "recording #12" },
      place: "1:02",
    });
    expect(citedByOfEvidence({ kind: "other", type: "source", id: "x", place: "" }, null)).toHaveProperty("error");
  });

  it("words the support as a change's evidence reads, and a line with its place and note", () => {
    expect(citedByLabel({ source: "Test Flyer", sourceId: 3, recordingId: null, contributorId: 5, contributor: "Pat Taper" })).toBe('source "Test Flyer", contributor Pat Taper');
    expect(citedByLabel({ sourceId: 3, recordingId: null, contributorId: null })).toBe("source #3");
    expect(citationLine({ label: 'source "Test Flyer"', place: "p. 4", note: "faint" })).toBe('source "Test Flyer", at p. 4 (faint)');
  });

  it("refuses a new citation with no support before the save", () => {
    const blank: PanelCitation = { key: "cite-new1", id: null, rev: 0, aspect: "SHOW_DATE", sourceId: null, recordingId: null, contributorId: null, label: "", place: "", note: "", removed: false };
    expect(citationChanges(1, [], [blank], "the show")[0].error).toBe("Pick a source, a recording or a contributor.");
  });

  it("counts a record's citations on every fact, without the removed ones", () => {
    const one: PanelCitation = { key: "cite-1", id: 1, rev: 1, aspect: "SEGMENT_EXTENT", sourceId: 9, recordingId: null, contributorId: null, label: "A source", place: "", note: "", removed: false };
    const citations = [one, { ...one, key: "cite-2", aspect: null }, { ...one, key: "cite-3", removed: true }];
    expect(citationCount(citations)).toBe(2);
    expect(citationCount(undefined)).toBe(0);
  });
});
