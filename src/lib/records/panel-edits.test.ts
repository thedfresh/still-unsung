import { describe, expect, it } from "vitest";
import type { CitationRow } from "./edit-types";
import { citationEdits } from "./panel-edits";

// Invented data only.

const row = (over: Partial<CitationRow>): CitationRow => ({ key: "cite-new-1", id: null, rev: 0, removed: false, aspect: null, sourceId: 7, recordingId: null, contributorId: null, label: "", place: "", citedOn: "", excerpt: "", note: "", ...over });

describe("the citations of a part of a record (a place's name, a band's member)", () => {
  it("saves a new citation as the show editor does, with its date and private excerpt", () => {
    const problems: string[] = [];
    const edits = citationEdits(30, { citations: [] }, { citations: [row({ place: "p. 4", citedOn: "2026-12-04", excerpt: " the sentence as written ", note: "clear" })] }, problems);
    expect(edits).toEqual([{ op: "create", type: "Citation", fields: { entityId: 30, aspect: null, sourceId: 7, place: "p. 4", citedOn: "2026-12-04", excerpt: "the sentence as written", note: "clear" } }]);
    expect(problems).toEqual([]);
  });

  it("refuses a cited-on date that cannot be, and a citation with no support", () => {
    const problems: string[] = [];
    citationEdits(30, { citations: [] }, { citations: [row({ citedOn: "2026-02-30" }), row({ key: "cite-new-2", sourceId: null })] }, problems);
    expect(problems).toHaveLength(2);
    expect(problems[0]).toMatch(/^Citation: Cited on: /);
    expect(problems[1]).toBe("Citation: Pick a source, a recording or a contributor.");
  });
});
