import { describe, expect, it } from "vitest";
import type { PublicSegmentDetails } from "@/lib/data/public/show-types";
import { buildDetailsRows } from "./details";
import { passagesSung } from "./details-lines";
import { details, hunterOut, passage, reference, set, song, talk, vocal } from "./test-objects";

const byId = (...list: PublicSegmentDetails[]) => new Map(list.map((d) => [d.segmentId, d]));

describe("passagesSung", () => {
  it("names each passage by its opening words, marks a repeat, an addition and a passage left out", () => {
    const v1 = passage("V1", { role: "VERSE", shownWording: "Down by the water" });
    const ch = passage("CH", { role: "CHORUS" });
    const v2 = passage("Over the hill and far", { role: "VERSE" });
    const v3 = passage("V3", { role: "VERSE" });
    const portion = [
      { id: 1, passage: v1 },
      { id: 2, passage: ch },
      { id: 3, passage: v2 },
      { id: 4, passage: ch },
      { id: 5, passage: v1 },
    ];
    const renditions = [
      { id: 10, passage: v2, portionEntryId: 3, change: "ADDED" as const, description: null, words: null },
      { id: 11, passage: v3, portionEntryId: null, change: "LEFT_OUT" as const, description: null, words: null },
    ];
    const sung = passagesSung(portion, renditions);
    expect(sung).toEqual(["Down by the water", "chorus", "Over the hill and far (added)", "chorus", "Down by the water (repeated)", "verse 3 (left out)"]);
    expect(sung.join(" ")).not.toMatch(/\b(V1|V3|CH)\b/);
  });
});

describe("buildDetailsRows", () => {

  it("shows the version and variants when not the usual ones, quotes, motifs and scoped vocals", () => {
    const a = song(1, "Alpha", { vocals: [vocal("Sam Singer", { id: 5 })] });
    const d = details(a.id, {
      wordsVersion: "the 1983 words",
      variants: [{ id: 1, name: "the long ending", description: "two more lines" }],
      references: [reference("Old Tune", { kind: "quotes", what: "work", certainty: "POSSIBLE" })],
      motifs: [{ id: 2, name: "lantern" }],
      vocals: [
        { id: 5, name: "Sam Singer", role: "LEAD", passage: null, scopeNote: null },
        { id: 6, name: "Pat Harmony", role: "HARMONY", passage: passage("CH", { role: "CHORUS" }), scopeNote: null },
      ],
    });
    const row = buildDetailsRows([set([a])], byId(d))[0].rows[0];
    expect(row.lines).toEqual([
      { label: "Version", items: ["words: the 1983 words"] },
      { label: "Variant", items: ["the long ending: two more lines"] },
      { label: "In the lyric", items: ["quotes Old Tune (possible)"] },
      { label: "Motifs", items: ["lantern"] },
      { label: "Vocals", items: ["Pat Harmony, harmony (chorus)"] },
    ]);
    expect(row.facts).toContain("Sung by Sam Singer.");
  });
});

describe("the reading view of an improvised piece", () => {
  // Invented: "Freedom Song", improvised, with "River Tune" woven through twice.
  const sung = song(20, "Freedom Song", { delivery: "SUNG", summary: "He sings about leaving.", joinsNext: true });
  const woven1 = song(21, "River Tune", { extent: "PARTIAL", joinsNext: true });
  const spoken = song(20, "Freedom Song", { delivery: "SPOKEN", summary: "He talks about the news.", joinsNext: true });
  const woven2 = song(21, "River Tune", { extent: "PARTIAL", hasGaps: true, joinsNext: true });
  const closing = song(20, "Freedom Song", { delivery: "SUNG" });
  // One run of five joined rows (item 148: no container). The piece ends at its last stretch.
  const run = [sung, woven1, spoken, woven2, closing];
  const verse1 = passage("V1", { role: "VERSE", shownWording: null });
  const chorus = passage("CH", { role: "CHORUS" });
  const map = byId(
    details(sung.id, { motifs: [{ id: 1, name: "blackbird" }, { id: 2, name: "cage" }] }),
    details(woven1.id, {
      portion: [
        { id: 1, passage: passage("When the river rises", { role: "VERSE" }) },
        { id: 2, passage: chorus },
      ],
    }),
    details(spoken.id, { references: [reference("Jo President"), reference("Old Song", { kind: "alludes to", what: "work", note: "Heard in the bridge, see [[song:Old Song]]." })] }),
    details(woven2.id, {
      portion: [{ id: 3, passage: verse1 }],
      renditions: [{ id: 4, passage: verse1, portionEntryId: 3, change: "CHANGED", description: "sings “heart” for “flame”", words: null }],
    }),
  );

  it("runs the stretches in order with their delivery, woven songs as opening lines, motifs and notes", () => {
    const piece = buildDetailsRows([set(run)], map)[0].rows[0].piece!;
    expect(piece.blocks.map((block) => block.kind)).toEqual(["stretch", "woven", "stretch", "woven", "stretch"]);
    expect(piece.blocks[0]).toMatchObject({ delivery: "Sung", text: "He sings about leaving.", isWords: false, motifs: ["blackbird", "cage"] });
    expect(piece.blocks[1]).toMatchObject({ title: "River Tune", sung: "“When the river rises…” + chorus" });
    expect(piece.blocks[2]).toMatchObject({ delivery: "Spoken", notes: [1, 2] });
    expect(piece.blocks[3]).toMatchObject({ sung: "verse 1" });
    // The generated words and the curator's description are kept apart: the page shows the description through PublicText.
    const woven = piece.blocks[3].kind === "woven" ? piece.blocks[3] : null;
    expect(woven?.extra).toEqual(expect.arrayContaining(["This night: verse 1", "The recording has a gap in this song."]));
    expect(woven?.curatorNotes).toEqual(["sings “heart” for “flame”"]);
    expect(piece.notes.map((note) => note.text)).toEqual(["Jo President (person). Mentions.", "Old Song (work). Alludes to."]);
    expect(piece.notes.map((note) => note.note)).toEqual([null, "Heard in the bridge, see [[song:Old Song]]."]);
    expect(JSON.stringify(piece)).not.toMatch(/\b(V1|CH)\b/);
  });
});

describe("rows Hunter sat out (HSA-400, item 153)", () => {
  it("greys a song he sat out and gives it the footnote; in a set he sat out, every row is grey and none repeats it", () => {
    const [played, satOutSet] = buildDetailsRows(
      [
        set([song(1, "Kept"), song(2, "Sat Out", { lineup: [hunterOut()], hunterSatOut: true })]),
        set([song(3, "Set Song"), song(4, "Also Out", { lineup: [hunterOut()], hunterSatOut: true })], { lineup: [hunterOut()], hunterSatOut: true }),
      ],
      new Map(),
    );
    expect(played.rows.map((row) => [row.title, row.satOut, row.facts])).toEqual([
      ["Kept", false, []],
      ["Sat Out", true, ["Hunter did not perform on this song."]],
    ]);
    expect(satOutSet.rows.map((row) => [row.satOut, row.facts])).toEqual([
      [true, []],
      [true, []],
    ]);
  });

  it("keeps the doubt of a song he probably sat out; a set he sat out says it with no doubt", () => {
    const doubted = song(1, "Doubted", { lineup: [hunterOut("PROBABLE")], hunterSatOut: true });
    const factsIn = (over: Parameters<typeof set>[1]) => buildDetailsRows([set([doubted], over)], new Map())[0].rows[0].facts;
    expect(factsIn({})).toEqual(["Hunter probably did not perform on this song."]);
    expect(factsIn({ hunterSatOut: true })).toEqual(["Hunter did not perform on this song."]);
    expect(factsIn({ hunterSatOut: true, lineup: [hunterOut()] })).toEqual([]);
  });

  it("leaves Hunter's absent line off an empty set he sat out, which says so in place of its songs", () => {
    const [out, unknown] = buildDetailsRows([set([], { hunterSatOut: true, lineup: [hunterOut()] }), set([])], new Map());
    expect([out.satOut, out.lineup]).toEqual([true, []]);
    expect([unknown.satOut, unknown.lineup]).toEqual([false, []]);
  });

  it("a set only a private entry says he sat out: every song row keeps the footnote, a talk row does not", () => {
    const [privateSet] = buildDetailsRows([set([song(1, "One"), talk("Hello")], { hunterSatOut: true })], new Map());
    expect(privateSet.rows.map((row) => [row.satOut, row.facts])).toEqual([
      [true, ["Hunter did not perform on this song."]],
      [true, []],
    ]);
  });
});
