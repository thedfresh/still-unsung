import { describe, expect, it } from "vitest";
import type { CitationRow, PanelDraft } from "./edit-types";
import { panelEdits } from "./panel-edits";

// Invented data only.

const empty: PanelDraft = { fields: { pageText: "", publicMark: true }, notes: [], citations: [], externalIds: [], references: [] };
const row = (over: Partial<CitationRow>): CitationRow => ({ key: "citation-new1", id: null, rev: 0, removed: false, aspect: "", kind: "source", target: "7", targetLabel: "", place: "", citedOn: "", excerpt: "", note: "", ...over });

describe("a record editor's citation (HSA-355)", () => {
  it("saves the date it was cited and the private excerpt, as the show editor does", () => {
    const problems: string[] = [];
    const draft = { ...empty, citations: [row({ place: "p. 4", citedOn: "2026-12-04", excerpt: " the sentence as written ", note: "clear" })] };
    expect(panelEdits(30, empty, draft, problems)).toEqual([
      { op: "create", type: "Citation", fields: { entityId: 30, aspect: null, sourceId: 7, place: "p. 4", citedOn: "2026-12-04", excerpt: "the sentence as written", note: "clear" } },
    ]);
    expect(problems).toEqual([]);
  });

  it("refuses a cited-on date that cannot be", () => {
    const problems: string[] = [];
    expect(panelEdits(30, empty, { ...empty, citations: [row({ citedOn: "2026-02-30" })] }, problems)).toEqual([]);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^Citation, cited on: /);
  });
});
