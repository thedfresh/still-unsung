import { describe, expect, it } from "vitest";
import type { PublicSegmentDetails } from "@/lib/data/public/show-types";
import { buildDetailsRows, isImprovisedPiece, lyricVariations, passagesSung } from "./details";
import { details, numbered, passage, reference, segment, set, song, talk } from "./test-objects";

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
  it("keeps every segment in order, talk in its place with what it names, and shows the counted numbers", () => {
    const a = song(1, "Alpha", { count: numbered(1) });
    const chat = talk("He thanks the crowd.");
    const b = song(2, "Beta", { joinsNext: true, count: numbered(2) });
    const aAgain = song(1, "Alpha", { count: numbered(1, true) });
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

  it("keeps a suite as a container with its parts", () => {
    const suite = song(9, "Suite", { children: [song(10, "Part One", { count: numbered(1) }), song(11, "Part Two", { count: numbered(2) })] });
    const row = buildDetailsRows([set([suite])], new Map())[0].rows[0];
    expect(isImprovisedPiece(suite)).toBe(false);
    expect(row.kind).toBe("container");
    expect(row.children.map((child) => [child.title, child.number])).toEqual([
      ["Part One", 1],
      ["Part Two", 2],
    ]);
  });
});

describe("the reading view of an improvised piece", () => {
  // Invented: "Freedom Song", improvised, with "River Tune" woven through twice.
  const sung = song(20, "Freedom Song", { delivery: "SUNG", summary: "He sings about leaving." });
  const woven1 = song(21, "River Tune", { extent: "PARTIAL" });
  const spoken = song(20, "Freedom Song", { delivery: "SPOKEN", summary: "He talks about the news." });
  const woven2 = song(21, "River Tune", { extent: "PARTIAL", hasGaps: true });
  const container = song(20, "Freedom Song", { children: [sung, woven1, spoken, woven2] });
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

  it("is found by its own stretches, and takes the place of the box of parts", () => {
    expect(isImprovisedPiece(container)).toBe(true);
    const row = buildDetailsRows([set([container])], map)[0].rows[0];
    expect(row.kind).toBe("piece");
    expect(row.children).toEqual([]);
    expect(row.piece?.meta).toBe("Improvised, with River Tune woven through.");
  });

  it("runs the stretches in order with their delivery, woven songs as opening lines, motifs and notes", () => {
    const piece = buildDetailsRows([set([container])], map)[0].rows[0].piece!;
    expect(piece.blocks.map((block) => block.kind)).toEqual(["stretch", "woven", "stretch", "woven"]);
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
    const piece = buildDetailsRows([set([container])], withWords)[0].rows[0].piece!;
    expect(piece.blocks[0]).toMatchObject({ text: "bye bye blackbird", isWords: true });
  });

  it("a woven song with no passages noted says so", () => {
    const bare = song(30, "Piece", { children: [song(30, "Piece"), segment({ workId: 31, workTitle: "Other" })] });
    const piece = buildDetailsRows([set([bare])], new Map())[0].rows[0].piece!;
    expect(piece.blocks[1]).toMatchObject({ kind: "woven", sung: "passages not noted" });
  });
});
