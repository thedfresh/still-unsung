import { describe, expect, it } from "vitest";
import type { PublicSegmentDetails } from "@/lib/data/public/show-types";
import { buildDetailsRows, lyricVariations, passagesSung } from "./details";
import { details, passage, reference, segment, set, song, talk } from "./test-objects";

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

describe("lyricVariations", () => {
  it("gives the description, and the words only when the read layer returned them", () => {
    const p = passage("Fare you well my honey", { role: "VERSE" });
    expect(lyricVariations([{ id: 1, passage: p, portionEntryId: null, change: "CHANGED", description: "sings “heart” for “flame”", words: null }])).toEqual([
      "Fare you well my honey: sings “heart” for “flame”",
    ]);
    expect(lyricVariations([{ id: 2, passage: null, portionEntryId: null, change: "CHANGED", description: null, words: "a heart to lay it down" }])).toEqual([
      "“a heart to lay it down”",
    ]);
    expect(lyricVariations([{ id: 3, passage: null, portionEntryId: null, change: "CHANGED", description: null, words: null }])).toEqual([]);
  });
});

describe("buildDetailsRows", () => {
  it("keeps every segment in order, talk in its place with what it names, and numbers by the counting rules", () => {
    const a = song(1, "Alpha");
    const chat = talk("He thanks the crowd.");
    const b = song(2, "Beta", { joinsNext: true });
    const aAgain = song(1, "Alpha");
    const sets = [set([a, chat, b, aAgain])];
    const rows = buildDetailsRows(sets, byId(details(chat.id, { references: [reference("Jane Example"), reference("Test Town", { what: "place" })] })))[0].rows;
    expect(rows.map((row) => [row.kind, row.title, row.number, row.continued])).toEqual([
      ["song", "Alpha", 1, false],
      ["talk", "Stage talk", null, false],
      ["song", "Beta", 2, false],
      ["song", "Alpha", null, true],
    ]);
    expect(rows[1].text).toBe("He thanks the crowd.");
    expect(rows[1].isWords).toBe(false);
    expect(rows[1].lines).toEqual([{ label: "Names", items: ["Jane Example (person)", "Test Town (place)"] }]);
  });

  it("shows the version and variants when not the usual ones, quotes, motifs and scoped vocals", () => {
    const a = song(1, "Alpha", { vocals: [{ id: 5, name: "Sam Singer", role: "LEAD", scoped: false }] });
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

  it("shows talk words only when the read layer returned them", () => {
    const chat = talk("A summary.");
    const rows = buildDetailsRows([set([chat])], byId(details(chat.id, { wordsAsHeard: "thank you, thank you" })))[0].rows;
    expect(rows[0]).toMatchObject({ text: "thank you, thank you", isWords: true });
  });

  it("gives a joined run of songs as flat rows, in order, with their numbers", () => {
    const rows = buildDetailsRows([set([song(10, "Part One", { joinsNext: true }), song(11, "Part Two")])], new Map())[0].rows;
    expect(rows.map((row) => [row.kind, row.title, row.number, row.joinsNext])).toEqual([
      ["song", "Part One", 1, true],
      ["song", "Part Two", 2, false],
    ]);
  });

  it("shows a song that comes back after another song as ordinary rows, not a reading view", () => {
    const rows = buildDetailsRows([set([song(1, "Dire Wolf", { joinsNext: true }), song(2, "Peggy-O", { joinsNext: true }), song(1, "Dire Wolf")])], new Map())[0].rows;
    expect(rows.map((row) => row.kind)).toEqual(["song", "song", "song"]);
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
    details(spoken.id, { references: [reference("Jo President"), reference("Old Song", { kind: "alludes to", what: "work" })] }),
    details(woven2.id, {
      portion: [{ id: 3, passage: verse1 }],
      renditions: [{ id: 4, passage: verse1, portionEntryId: 3, change: "CHANGED", description: "sings “heart” for “flame”", words: null }],
    }),
  );

  it("is found in a run by its own stretches, and takes the place of the run's rows", () => {
    const rows = buildDetailsRows([set([song(1, "Opener"), ...run, song(3, "Closer")])], map)[0].rows;
    expect(rows.map((row) => [row.kind, row.title])).toEqual([["song", "Opener"], ["piece", "Freedom Song"], ["song", "Closer"]]);
    expect(rows[1].piece?.meta).toBe("Improvised, with River Tune woven through.");
  });

  it("runs the stretches in order with their delivery, woven songs as opening lines, motifs and notes", () => {
    const piece = buildDetailsRows([set(run)], map)[0].rows[0].piece!;
    expect(piece.blocks.map((block) => block.kind)).toEqual(["stretch", "woven", "stretch", "woven", "stretch"]);
    expect(piece.blocks[0]).toMatchObject({ delivery: "Sung", text: "He sings about leaving.", isWords: false, motifs: ["blackbird", "cage"] });
    expect(piece.blocks[1]).toMatchObject({ title: "River Tune", sung: "“When the river rises…” + chorus" });
    expect(piece.blocks[2]).toMatchObject({ delivery: "Spoken", notes: [1, 2] });
    expect(piece.blocks[3]).toMatchObject({ sung: "verse 1" });
    expect(piece.blocks[3].kind === "woven" && piece.blocks[3].extra).toEqual(
      expect.arrayContaining(["This night: verse 1: sings “heart” for “flame”", "The recording has a gap in this song."]),
    );
    expect(piece.notes.map((note) => note.text)).toEqual(["Jo President (person). Mentions.", "Old Song (work). Alludes to."]);
    expect(JSON.stringify(piece)).not.toMatch(/\b(V1|CH)\b/);
  });

  it("prints the words as heard only when the read layer returned them", () => {
    const withWords = new Map(map);
    withWords.set(sung.id, details(sung.id, { wordsAsHeard: "bye bye blackbird" }));
    const piece = buildDetailsRows([set(run)], withWords)[0].rows[0].piece!;
    expect(piece.blocks[0]).toMatchObject({ text: "bye bye blackbird", isWords: true });
  });

  it("a woven song with no passages noted says so", () => {
    const bare = [song(30, "Piece", { delivery: "SPOKEN", joinsNext: true }), segment({ workId: 31, workTitle: "Other", joinsNext: true }), song(30, "Piece", { delivery: "SPOKEN" })];
    const piece = buildDetailsRows([set(bare)], new Map())[0].rows[0].piece!;
    expect(piece.blocks[1]).toMatchObject({ kind: "woven", sung: "passages not noted" });
  });

  it("renders every row of a piece whose first stretch is spoken and does not count", () => {
    const rows = [
      song(40, "Recited", { delivery: "SPOKEN", workCounts: false, joinsNext: true }),
      song(41, "Woven", { joinsNext: true }),
      song(40, "Recited", { delivery: "SPOKEN", workCounts: false }),
    ];
    const found = buildDetailsRows([set(rows)], new Map())[0].rows;
    expect(found.map((row) => row.kind)).toEqual(["piece"]);
    expect(found[0].piece?.blocks.map((block) => block.kind)).toEqual(["stretch", "woven", "stretch"]);
  });
});
