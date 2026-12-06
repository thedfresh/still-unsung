import { describe, expect, it } from "vitest";
import type { PublicCitation, PublicSegmentSources, PublicShowSources } from "@/lib/data/public/show-types";
import { buildShowSources } from "./sources";
import { set, show, song, vocal } from "./test-objects";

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
  it("names the lineup's people in the Lineup claim, because the Sources view has no Who played card", () => {
    const s = show({
      id: 110,
      lineup: [
        { id: 1, name: "Jane Doe", instruments: ["guitar"], role: "member", certainty: "CONFIRMED" },
        { id: 2, name: "John Roe", instruments: [], role: "guest", certainty: "POSSIBLE" },
      ],
    });
    const lineup = buildShowSources(s, evidence([citation(110, { aspect: "SHOW_LINEUP", source: notebook })])).claims.find((c) => c.label === "Lineup");
    expect(lineup?.value).toBe("Jane Doe (guitar); John Roe, guest, possible");
    expect(lineup?.value).not.toContain("Who played");
    expect(lineup?.notes).toHaveLength(1);
  });

  it("gives each lineup person their own mark in the Lineup claim, labelled Lineup, and notes when the lineup is the band's", () => {
    const s = show({
      id: 110,
      lineupFromBand: true,
      lineup: [
        { id: 1, name: "Jane Doe", instruments: ["guitar"], role: "member", certainty: "CONFIRMED" },
        { id: 2, name: "John Roe", instruments: [], role: "guest", certainty: "POSSIBLE" },
      ],
    });
    const view = buildShowSources(s, evidence([citation(2, { source: notebook })]));
    const lineup = view.claims.find((c) => c.label === "Lineup");
    expect(lineup?.parts).toEqual([
      { text: "Jane Doe (guitar)", notes: [] },
      { text: "John Roe, guest, possible", notes: [1] },
    ]);
    expect(lineup?.extra).toBe("From the band's lineup on this date.");
    expect(view.notes[0].claim).toBe("Lineup: John Roe");
    expect(JSON.stringify(view)).not.toContain("Who played");
  });

  it("puts every footnote number on the page at least once: in a claim, a person, a segment row or a recording", () => {
    const alpha = song(1, "Alpha");
    const s = show({
      id: 100,
      lineup: [{ id: 1, name: "Jane Doe", instruments: [], role: "member", certainty: "PROBABLE" }],
      sets: [set([alpha], { id: 200 })],
      recordings: [{ id: 400, type: "audience", taper: "Test Taper", lengthMinutes: null, inCirculation: true, links: [] }],
    });
    const view = buildShowSources(
      s,
      evidence([
        citation(100, { aspect: "SHOW_DATE", source: notebook }),
        citation(1, { source: notebook }),
        citation(alpha.id, { source: notebook }),
        citation(400, { aspect: "RECORDING_LENGTH", source: notebook }),
      ]),
    );
    const marked = new Set<number>([
      ...view.claims.flatMap((c) => [...c.notes, ...(c.parts ?? []).flatMap((p: { notes: number[] }) => p.notes)]),
      ...[...view.segments.values()].flatMap((m) => m.notes),
      ...view.recordings.flatMap((r) => r.notes),
    ]);
    expect(view.notes.length).toBeGreaterThan(3);
    expect(view.notes.filter((n) => !marked.has(n.number))).toEqual([]);
  });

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

  it("names the claim of each show-editor citation aspect: whether Hunter performed, the set's facts, the segment's join, singers and speaker", () => {
    const alpha = song(1, "Alpha");
    const s = show({ id: 100, sets: [set([alpha], { id: 200, label: "Set 1" })] });
    const cite = (entityId: number, aspect: string) => citation(entityId, { aspect, source: notebook });
    const view = buildShowSources(
      s,
      evidence([
        cite(100, "SHOW_HUNTER_PERFORMED"),
        cite(200, "SET_TYPE"),
        cite(200, "SET_BAND"),
        cite(200, "SET_INCOMPLETE_REASON"),
        cite(alpha.id, "SEGMENT_JOIN"),
        cite(alpha.id, "SEGMENT_VOCALS"),
        cite(alpha.id, "SEGMENT_DELIVERED_BY"),
      ]),
    );
    const linesOf = (claim: string) => view.notes.find((n) => n.claim.startsWith(claim))?.lines;
    expect(linesOf("The show")).toEqual(["Whether Hunter performed: Test Notebook (journal)."]);
    expect(linesOf("Setlist")).toEqual([
      "Set 1, the set type: Test Notebook (journal).",
      "Set 1, the band of the set: Test Notebook (journal).",
      "Set 1, why the setlist is incomplete: Test Notebook (journal).",
    ]);
    expect(linesOf("Alpha")).toEqual([
      "How it runs into the next: Test Notebook (journal).",
      "Who sang: Test Notebook (journal).",
      "Who spoke or performed it: Test Notebook (journal).",
    ]);
  });

  it("lists a set's lineup citation and its lineup entries' citations under Lineup, not Setlist (HSA-348)", () => {
    const guest = { id: 600, name: "Test Guest", instruments: [], role: "guest" as const, certainty: "CONFIRMED" as const };
    const s = show({ id: 100, lineup: [{ ...guest, id: 601, name: "Test Member", role: "member" as const }], sets: [set([song(1, "Alpha")], { id: 200, label: "Set 1", lineup: [guest] })] });
    const view = buildShowSources(s, evidence([citation(200, { aspect: "SHOW_LINEUP", source: notebook }), citation(200, { aspect: "SET_TYPE", source: notebook }), citation(600, { source: notebook })]));
    const linesOf = (claim: string) => view.notes.find((n) => n.claim.startsWith(claim))?.lines;
    expect(linesOf("Setlist")).toEqual(["Set 1, the set type: Test Notebook (journal)."]);
    expect(linesOf("Lineup")).toEqual(["Set 1, the lineup: Test Notebook (journal).", "Set 1, Test Guest: Test Notebook (journal)."]);
  });

  it("keeps a set's lineup citations under Setlist, with no Lineup claim, when the show has no lineup (HSA-348)", () => {
    const guest = { id: 600, name: "Test Guest", instruments: [], role: "guest" as const, certainty: "CONFIRMED" as const };
    const s = show({ id: 100, lineup: [], sets: [set([song(1, "Alpha")], { id: 200, label: "Set 1", lineup: [guest] })] });
    const view = buildShowSources(s, evidence([citation(200, { aspect: "SHOW_LINEUP", source: notebook }), citation(600, { source: notebook })]));
    expect(view.notes.some((n) => n.claim.startsWith("Lineup"))).toBe(false);
    expect(view.notes.find((n) => n.claim.startsWith("Setlist"))?.lines).toEqual(["Set 1, the lineup: Test Notebook (journal).", "Set 1, Test Guest: Test Notebook (journal)."]);
  });

  it("lists a citation on a singer entry under its song, by the singer's name", () => {
    const alpha = song(1, "Alpha", { vocals: [vocal("Test Singer", { id: 700, role: "HARMONY", songLead: false })] });
    const view = buildShowSources(show({ sets: [set([alpha])] }), evidence([citation(700, { aspect: "SEGMENT_VOCALS", source: notebook })]));
    expect(view.segments.get(alpha.id)?.notes).toHaveLength(1);
    expect(view.notes.find((n) => n.claim === "Alpha")?.lines).toContain("Test Singer, harmony vocal: Test Notebook (journal).");
  });

  it("never uses the word verified", () => {
    const alpha = song(1, "Alpha", { workCertainty: "PROBABLE" });
    const view = buildShowSources(show({ sets: [set([alpha])] }), evidence([citation(alpha.id, { source: notebook })]));
    expect(JSON.stringify(view)).not.toMatch(/verified/i);
  });
});
