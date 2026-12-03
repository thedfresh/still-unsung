import { describe, expect, it } from "vitest";
import type { PublicCitation, PublicSegmentSources, PublicShowSources } from "@/lib/data/public/show-types";
import { buildShowSources } from "./sources";
import { set, show, song } from "./test-objects";

let nextId = 5000;

function citation(entityId: number, over: Partial<PublicCitation> = {}): PublicCitation {
  return {
    id: (nextId += 1),
    entityId,
    aspect: null,
    source: null,
    recording: null,
    contributor: null,
    hasContributor: false,
    place: null,
    citedOn: null,
    note: null,
    ...over,
  };
}


function evidence(citations: PublicCitation[], segments: PublicSegmentSources[] = []): PublicShowSources {
  return { citations, segments: new Map(segments.map((s) => [s.segmentId, s])) };
}

const notebook = { id: 1, title: "Test Notebook", kind: "journal" };
const tape = { id: 2, type: "audience" };

describe("buildShowSources", () => {
  it("gives every claim with a citation its footnote, in reading order, and none to a claim without", () => {
    const alpha = song(1, "Alpha");
    const beta = song(2, "Beta");
    const s = show({
      id: 100,
      placeName: "Test Hall",
      bill: [{ id: 300, role: "opener", name: "Test Opener", certainty: "PROBABLE" }],
      sets: [set([alpha, beta], { id: 200 })],
    });
    const view = buildShowSources(
      s,
      evidence([
        citation(100, { aspect: "SHOW_PLACE", source: notebook }),
        citation(100, { aspect: "SHOW_SETLIST", recording: tape, hasContributor: true, contributor: "Jane Doe" }),
        citation(alpha.id, { aspect: "SEGMENT_IDENTIFICATION", source: notebook }),
      ]),
    );
    expect(view.claims.map((c) => [c.label, c.notes])).toEqual([
      ["Date", []],
      ["Status", []],
      ["Place", [1]],
      // A bill row that is not confirmed is explained, even with no citation.
      ["Bill", [2]],
      ["Setlist", [3]],
    ]);
    expect(view.claims[2].value).toBe("Test Hall (the name this show used)");
    expect(view.notes[1].lines).toEqual(["This bill entry: probable, the curator's judgment; no source is recorded."]);
    expect(view.segments.get(alpha.id)?.notes).toEqual([4]);
    expect(view.notes[3]).toEqual({ number: 4, claim: "Alpha", lines: ["Which song it is: Test Notebook (journal)."] });
    expect(view.segments.get(beta.id)?.notes).toEqual([]);
  });

  it("never uses the word verified", () => {
    const alpha = song(1, "Alpha", { workCertainty: "PROBABLE" });
    const view = buildShowSources(show({ sets: [set([alpha])] }), evidence([citation(alpha.id, { source: notebook })]));
    expect(JSON.stringify(view)).not.toMatch(/verified/i);
  });
});
