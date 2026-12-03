import { describe, expect, it } from "vitest";
import type { PublicCitation, PublicSegmentSources, PublicShowSources } from "@/lib/data/public/show-types";
import { buildDetailsRows } from "./details";
import { certaintyLine, citationText } from "@/lib/data/wording";
import { buildShowSources, withSourceMarks } from "./sources";
import { set, show, song, talk } from "./test-objects";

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

function extras(segmentId: number, over: Partial<PublicSegmentSources> = {}): PublicSegmentSources {
  return { segmentId, transcribedBy: null, inheritedParts: null, firstKnown: [], ...over };
}

function evidence(citations: PublicCitation[], segments: PublicSegmentSources[] = []): PublicShowSources {
  return { citations, segments: new Map(segments.map((s) => [s.segmentId, s])) };
}

const notebook = { id: 1, title: "Test Notebook", kind: "journal" };
const tape = { id: 2, type: "audience" };

describe("citationText", () => {
  it("names the source, its kind, the place, the contributor, the date and the note", () => {
    expect(citationText(citation(1, { source: notebook, place: "page 12", note: "Hard to read" }))).toBe("Test Notebook (journal), at page 12. Hard to read.");
    expect(citationText(citation(1, { recording: tape, place: "41:10", hasContributor: true, contributor: "Jane Doe", citedOn: "2024-03-01" }))).toBe(
      "Audience recording, at 41:10: listened by Jane Doe, on 2024-03-01.",
    );
  });

  it("never names a contributor who is not public", () => {
    expect(citationText(citation(1, { hasContributor: true }))).toBe("Report by a contributor.");
    expect(citationText(citation(1, { recording: tape, hasContributor: true }))).toBe("Audience recording: listened by a contributor.");
  });
});

describe("certaintyLine", () => {
  it("says nothing for a confirmed claim, and says who judged any other", () => {
    expect(certaintyLine("the date", "CONFIRMED", true)).toBeNull();
    expect(certaintyLine("the date", "PROBABLE", true)).toBe("The date: probable, judged from the sources in this note.");
    expect(certaintyLine("the date", "POSSIBLE", false)).toBe("The date: possible, the curator's judgment; no source is recorded.");
  });
});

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

  it("explains a song that is not confirmed, with its citation", () => {
    const alpha = song(1, "Alpha", { playedCertainty: "PROBABLE" });
    const view = buildShowSources(
      show({ sets: [set([alpha])] }),
      evidence([citation(alpha.id, { aspect: "SEGMENT_PLAYED", hasContributor: true, contributor: "Jane Doe", note: "The taper's notes say I think" })]),
    );
    const note = view.notes.find((n) => n.claim.startsWith("Alpha"));
    expect(note?.lines).toEqual(["That it was played: probable, judged from the sources in this note.", "That it was played: Report by Jane Doe. The taper's notes say I think."]);
  });

  it("names who transcribed stage talk, and the source of an interview", () => {
    const stage = talk("He talks about the weather.");
    const interview = talk("He talks about his books.", { workId: 77, workTitle: "Radio Interview", workCounts: false });
    const view = buildShowSources(
      show({ sets: [set([stage, interview])] }),
      evidence([citation(77, { aspect: "WORK_DATE", source: { id: 9, title: "Radio Station Log", kind: null } })], [extras(stage.id, { transcribedBy: "Jane Doe" })]),
    );
    expect(view.notes.map((n) => [n.claim, n.lines])).toEqual([
      ["Stage talk", ["Words transcribed by Jane Doe."]],
      ["Radio Interview", ["The interview, the date of the work: Radio Station Log."]],
    ]);
  });

  it("marks a fixed suite's parts as inherited, and names where a variant was first known from", () => {
    const suite = song(1, "Moon Suite");
    const alpha = song(2, "Alpha");
    const view = buildShowSources(
      show({ sets: [set([suite, alpha])] }),
      evidence(
        [citation(900, { aspect: "VARIANT_FIRST_KNOWN_FROM", source: notebook })],
        [
          extras(suite.id, { inheritedParts: ["Part One", "Part Two"] }),
          extras(alpha.id, { firstKnown: [{ id: 900, label: "Long ending", from: "Jane Doe", origin: "John Roe", originCertainty: "POSSIBLE" }] }),
        ],
      ),
    );
    expect(view.segments.get(suite.id)?.lines).toEqual([{ label: "Parts (inherited from the suite, not checked)", items: ["Part One", "Part Two"] }]);
    expect(view.segments.get(alpha.id)?.lines).toEqual([{ label: "First known from", items: ["Long ending: first known from Jane Doe; origin: John Roe (possible)"] }]);
    expect(view.notes[view.notes.length - 1].lines).toEqual(["Long ending, first known from: Test Notebook (journal)."]);
  });

  it("names each recording's taper and the claims it supports, and lists every source once", () => {
    const alpha = song(1, "Alpha");
    const s = show({
      id: 100,
      sets: [set([alpha])],
      recordings: [{ id: 2, type: "audience", taper: "Jane Taper", lengthMinutes: 90, inCirculation: true, links: [] }],
    });
    const view = buildShowSources(
      s,
      evidence([
        citation(100, { aspect: "SHOW_SETLIST", recording: tape }),
        citation(alpha.id, { aspect: "SEGMENT_IDENTIFICATION", recording: tape }),
        citation(alpha.id, { aspect: "SEGMENT_WORDS", source: notebook }),
      ]),
    );
    expect(view.recordings).toEqual([{ id: 2, taper: "Jane Taper", supports: [{ claim: "Setlist: as below", note: 1 }, { claim: "Alpha", note: 2 }], notes: [] }]);
    expect(view.sources.map((entry) => [entry.label, entry.notes])).toEqual([
      ["Audience recording", [1, 2]],
      ["Test Notebook (journal)", [2]],
    ]);
  });

  it("never uses the word verified", () => {
    const alpha = song(1, "Alpha", { workCertainty: "PROBABLE" });
    const view = buildShowSources(show({ sets: [set([alpha])] }), evidence([citation(alpha.id, { source: notebook })]));
    expect(JSON.stringify(view)).not.toMatch(/verified/i);
  });
});

describe("withSourceMarks", () => {
  it("puts the footnote numbers and the extra lines on the Details rows", () => {
    const alpha = song(1, "Alpha");
    const rows = buildDetailsRows([set([alpha])], new Map());
    const marked = withSourceMarks(rows, new Map([[alpha.id, { notes: [3], lines: [{ label: "First known from", items: ["x"] }] }]]));
    expect(marked[0].rows[0].sourceNotes).toEqual([3]);
    expect(marked[0].rows[0].lines).toEqual([{ label: "First known from", items: ["x"] }]);
    expect(rows[0].rows[0].sourceNotes).toEqual([]);
  });
});
