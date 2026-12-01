import { describe, expect, it } from "vitest";
import { draftOfData, editsOf, newKey, type DraftDoc, type DraftSegment } from "./draft";
import { buildChanges } from "./draft-changes";
import { rebaseAfterSave } from "./draft-rebase";
import { addBlankRow, advance, chooseNewWork, chooseTalk, chooseUnknownSong, insertAbove, pickIfTyped, pickWork, removeBlankRow, rowBefore, setSegue, toggleSegue, typeTitle } from "./draft-rows";
import type { ShowEditData } from "./edit-types";
import { chipsOf, lyricsLine, rowState, titleText } from "./setlist-row";

const show: ShowEditData = {
  id: 1,
  rev: 1,
  title: "Invented show",
  defaultWorkKindId: 7,
  year: 1980,
  month: 2,
  day: 4,
  dateAsWritten: null,
  place: null,
  placeNameId: null,
  billedAs: null,
  band: null,
  status: "TOOK_PLACE",
  bill: [],
  sets: [{ id: 20, rev: 1, position: 1, setTypeId: 1, setTypeName: "First set", band: null, incompleteReasonId: null, segments: [] }],
  notes: [],
  setTypes: [{ id: 1, label: "First set" }],
  incompleteReasons: [],
  publicHref: null,
  legacy: null,
};
const SET = "set-20";

/** A doc with one set, and a row added at the end each time `row` runs. */
function withRows(count: number): { doc: DraftDoc; keys: string[] } {
  let doc = draftOfData(show);
  const keys: string[] = [];
  for (let i = 0; i < count; i += 1) {
    keys.push(newKey(doc, "seg").key);
    doc = addBlankRow(doc, SET, { kind: "end" });
  }
  return { doc, keys };
}

const rows = (doc: DraftDoc): DraftSegment[] => doc.sets[0].segments;
const find = (doc: DraftDoc, key: string) => rows(doc).find((s) => s.key === key)!;
const song = { id: 500, label: "Invented Song", defaultDelivery: null };

describe("row states", () => {
  it("starts blank, becomes unresolved when typed, and keeps the title", () => {
    const { doc, keys } = withRows(1);
    expect(rowState(find(doc, keys[0]))).toBe("blank");
    const typed = typeTitle(doc, SET, keys[0], "Xyz");
    expect(rowState(find(typed, keys[0]))).toBe("unresolved");
    expect(titleText(find(typed, keys[0]))).toBe("Xyz");
  });

  it("picks a work, then loses it when the text changes", () => {
    const { doc, keys } = withRows(1);
    const picked = pickWork(typeTitle(doc, SET, keys[0], "Inv"), SET, keys[0], song);
    expect(rowState(find(picked, keys[0]))).toBe("work");
    expect(titleText(find(picked, keys[0]))).toBe("Invented Song");
    const retyped = typeTitle(picked, SET, keys[0], "Invented So");
    expect(find(retyped, keys[0]).values.workId).toBeNull();
    expect(rowState(find(retyped, keys[0]))).toBe("unresolved");
  });

  it("ignores a late pick for text that is no longer in the field", () => {
    const { doc, keys } = withRows(1);
    const typed = typeTitle(doc, SET, keys[0], "Inve");
    expect(find(pickIfTyped(typed, SET, keys[0], "Inv", song), keys[0]).values.workId).toBeNull();
    expect(find(pickIfTyped(typed, SET, keys[0], "Inve", song), keys[0]).values.workId).toBe(500);
  });

  it("makes talk and an unknown song with no work, and keeps the typed text as the summary", () => {
    const { doc, keys } = withRows(2);
    const talk = chooseTalk(typeTitle(doc, SET, keys[0], "Banter about the tape"), SET, keys[0]);
    expect(rowState(find(talk, keys[0]))).toBe("talk");
    expect(find(talk, keys[0]).values).toMatchObject({ workId: null, delivery: "SPOKEN", summary: "Banter about the tape" });
    const unknown = chooseUnknownSong(typeTitle(doc, SET, keys[1], "some blues"), SET, keys[1]);
    expect(rowState(find(unknown, keys[1]))).toBe("unknown");
    expect(find(unknown, keys[1]).values).toMatchObject({ workId: null, delivery: "", summary: "some blues" });
  });

  it("takes a new work from the typed title only when a title is typed", () => {
    const { doc, keys } = withRows(1);
    expect(find(chooseNewWork(doc, SET, keys[0]), keys[0]).newWork).toBeUndefined();
    const made = chooseNewWork(typeTitle(doc, SET, keys[0], "  Fresh Tune "), SET, keys[0]);
    expect(rowState(find(made, keys[0]))).toBe("newWork");
    expect(find(made, keys[0]).workLabel).toBe("Fresh Tune");
  });
});

describe("moving between rows", () => {
  it("goes to a blank next row, and adds a row after a filled next row or the last row", () => {
    const { doc, keys } = withRows(2);
    const first = advance(doc, SET, keys[0]);
    expect(first.focusKey).toBe(keys[1]);
    expect(rows(first.doc)).toHaveLength(2);
    const filled = typeTitle(doc, SET, keys[1], "Next");
    const second = advance(filled, SET, keys[0]);
    expect(rows(second.doc)).toHaveLength(3);
    expect(rows(second.doc)[1].key).toBe(second.focusKey);
    expect(rowState(rows(second.doc)[1])).toBe("blank");
    const last = advance(filled, SET, keys[1]);
    expect(rows(last.doc).map((s) => s.key)).toEqual([keys[0], keys[1], last.focusKey]);
  });

  it("adds a row above and finds the row before", () => {
    const { doc, keys } = withRows(2);
    const above = insertAbove(doc, SET, keys[1]);
    expect(rows(above.doc).map((s) => s.key)).toEqual([keys[0], above.focusKey, keys[1]]);
    expect(rowBefore(above.doc, SET, keys[1])).toBe(above.focusKey);
    expect(rowBefore(above.doc, SET, keys[0])).toBeNull();
  });

  it("removes only a blank new row with no children", () => {
    const { doc, keys } = withRows(2);
    expect(rows(removeBlankRow(doc, SET, keys[1]))).toHaveLength(1);
    const typed = typeTitle(doc, SET, keys[1], "x");
    expect(rows(removeBlankRow(typed, SET, keys[1]))).toHaveLength(2);
  });

  it("toggles and sets the segue", () => {
    const { doc, keys } = withRows(1);
    expect(find(toggleSegue(doc, SET, keys[0]), keys[0]).values.joinsNext).toBe(true);
    expect(find(setSegue(doc, SET, keys[0], true), keys[0]).values.joinsNext).toBe(true);
    expect(setSegue(doc, SET, keys[0], false)).toBe(doc);
  });
});

describe("chips and the lyrics line", () => {
  const row = (patch: Partial<DraftSegment>, values: Partial<DraftSegment["values"]> = {}): DraftSegment => {
    const { doc, keys } = withRows(1);
    const base = pickWork(doc, SET, keys[0], song);
    const segment = find(base, keys[0]);
    return { ...segment, ...patch, values: { ...segment.values, ...values } };
  };

  it("shows no chip for the defaults", () => {
    expect(chipsOf(row({}))).toEqual([]);
    expect(chipsOf(row({}, { delivery: "SUNG" }))).toEqual([]);
    expect(chipsOf(row({ workDefaultDelivery: "SUNG_A_CAPPELLA" }, { delivery: "SUNG_A_CAPPELLA" }))).toEqual([]);
  });

  it("shows a chip for each fact that differs", () => {
    const facts = { cutAtStart: true, cutAtEnd: true, hasGaps: true, guests: ["Guest One"], leadSinger: "Singer", lyrics: { passages: [], motifs: [], newWords: [] } };
    expect(chipsOf(row({ facts }, { delivery: "PLAYED", extent: "FRAGMENT" }))).toEqual([
      "played, no words",
      "fragment",
      "cut at start",
      "cut at end",
      "gaps",
      "guest: Guest One",
      "lead: Singer",
    ]);
    expect(chipsOf(row({ workDefaultDelivery: "SUNG_A_CAPPELLA" }, { delivery: "SUNG" }))).toEqual(["sung"]);
  });

  it("has no chips for a blank or unresolved row, and none for the extent of talk", () => {
    const { doc, keys } = withRows(1);
    expect(chipsOf(find(typeTitle(doc, SET, keys[0], "x"), keys[0]))).toEqual([]);
    const talk = find(chooseTalk(typeTitle(doc, SET, keys[0], "x"), SET, keys[0]), keys[0]);
    expect(chipsOf({ ...talk, values: { ...talk.values, extent: "PARTIAL" } })).toEqual([]);
  });

  it("words the lyrics line, and gives none when there are no lyrics", () => {
    expect(lyricsLine(undefined)).toBeNull();
    expect(lyricsLine({ passages: [], motifs: [], newWords: [] })).toBeNull();
    expect(lyricsLine({ passages: ["verse 1", "verse 2"], motifs: ["a motif"], newWords: ["bridge"] })).toBe("Passages: verse 1, verse 2 · Motifs: a motif · New words: bridge");
  });
});

describe("the changes of the rows", () => {
  const changesOf = (work: DraftDoc, kind: number | null = 7) => buildChanges(draftOfData(show), work, show.setTypes, kind);

  it("saves nothing for a blank row", () => {
    expect(changesOf(withRows(2).doc)).toEqual([]);
  });

  it("blocks an unresolved title, and names the three choices", () => {
    const { doc, keys } = withRows(1);
    const [change] = changesOf(typeTitle(doc, SET, keys[0], "Unlisted"));
    expect(change.error).toContain("Choose New work, Talk or Unknown song");
  });

  it("makes a new work in the same save, ahead of its segment, with a ref", () => {
    const { doc, keys } = withRows(1);
    const [change] = changesOf(chooseNewWork(typeTitle(doc, SET, keys[0], "Fresh Tune"), SET, keys[0]));
    expect(change.error).toBeUndefined();
    const [work, segment] = change.edits;
    expect(work).toMatchObject({ op: "create", type: "Work", fields: { title: "Fresh Tune", workKindId: 7 } });
    expect(segment).toMatchObject({ op: "create", type: "Segment", fields: { workId: { ref: work.ref } } });
    expect(change.lines.find((line) => line.field === "Work")?.after).toBe("Fresh Tune (new work)");
  });

  it("refuses a new work when the lists have no work kind", () => {
    const { doc, keys } = withRows(1);
    const [change] = changesOf(chooseNewWork(typeTitle(doc, SET, keys[0], "Fresh Tune"), SET, keys[0]), null);
    expect(change.error).toContain("work kind");
  });

  it("saves talk as a spoken segment and an unknown song as a segment with no work", () => {
    const { doc, keys } = withRows(2);
    const next = chooseUnknownSong(typeTitle(chooseTalk(typeTitle(doc, SET, keys[0], "Chat"), SET, keys[0]), SET, keys[1], "Mystery"), SET, keys[1]);
    const edits = editsOf(changesOf(next), new Set(changesOf(next).map((c) => c.key)));
    expect(edits[0].fields).toMatchObject({ delivery: "SPOKEN", summary: "Chat" });
    expect(edits[0].fields).not.toHaveProperty("workId");
    expect(edits[1].fields).not.toHaveProperty("delivery");
    expect(edits[1].fields).not.toHaveProperty("workId");
  });

  it("keeps a segue run: joinsNext goes in the edit", () => {
    const { doc, keys } = withRows(2);
    const next = setSegue(pickWork(typeTitle(doc, SET, keys[0], "I"), SET, keys[0], song), SET, keys[0], true);
    const edits = changesOf(typeTitle(next, SET, keys[1], "I")).flatMap((c) => c.edits);
    expect(edits[0].fields).toMatchObject({ joinsNext: "RUNS_INTO", workId: 500 });
  });

  it("keeps the new work out of a second save after a partial save", () => {
    const { doc, keys } = withRows(1);
    const work = chooseNewWork(typeTitle(doc, SET, keys[0], "Fresh Tune"), SET, keys[0]);
    const changes = changesOf(work);
    const stored: ShowEditData = {
      ...show,
      sets: [
        {
          ...show.sets[0],
          segments: [{ id: 90, rev: 1, parentId: null, sortKey: "a", depth: 0, number: "1", workId: 91, workTitle: "Fresh Tune", delivery: null, extent: "COMPLETE", joinsNext: false, portionNote: null, summary: null, workDefaultDelivery: null, cutAtStart: false, cutAtEnd: false, hasGaps: false, guests: [], leadSinger: null, lyrics: { passages: [], motifs: [], newWords: [] }, attached: [] }],
        },
      ],
    };
    // The segment saved, but the show did not: the rest of the draft rebases onto the stored show.
    const rebased = rebaseAfterSave(draftOfData(show), work,[...changes, { key: "show", kind: "changed", title: "The show", lines: [], edits: [], needs: [] }], new Set(changes.map((c) => c.key)), stored);
    const segment = rebased?.work.sets[0].segments[0];
    expect(segment).toMatchObject({ id: 90, newWork: false, workLabel: "Fresh Tune", values: { workId: 91 } });
  });
});
