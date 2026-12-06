import { describe, expect, it } from "vitest";
import { draftOfData, type DraftDoc } from "./draft";
import { addSegment, patchSegment } from "./draft-ops";
import { buildChanges } from "./draft-changes";
import {
  breakBefore,
  canJoinAbove,
  deletedRuns,
  joinWithAbove,
  liveSets,
  moveToNewSet,
  relocate,
  removeRows,
  removeSet,
  restoreRow,
  restoreRows,
  rowKeys,
  stepRow,
  stepRows,
} from "./draft-moves";
import type { EditAttached, EditSegment, ShowEditData } from "./edit-types";
import { editSegmentDetails, editShowExtras } from "./test-objects";

const segment = (id: number, sortKey: string, extra: Partial<EditSegment> = {}): EditSegment => ({
  id,
  rev: 1,
  sortKey,
  number: String(id),
  workId: null,
  workTitle: `Song ${id}`,
  delivery: null,
  extent: "COMPLETE",
  joinsNext: false,
  portionNote: null,
  summary: `Row ${id}`,
  workDefaultDelivery: null,
  cutAtStart: false,
  cutAtEnd: false,
  hasGaps: false,
  details: editSegmentDetails(),
  lineup: [],
  vocals: [],
  lyrics: { passages: [], motifs: [], newWords: [] }, lyricRecords: { portion: [], variants: [], renditions: [] },
  attached: [],
  pageText: "",
  publicMark: true,
  ...extra,
});

const setTypes = [
  { id: 1, label: "First set" },
  { id: 2, label: "Second set" },
];

const makeShow = (attached: EditAttached[] = []): ShowEditData => ({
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
  lineup: [],
  lineupBands: [],
  instruments: [],
  sets: [
    { id: 20, rev: 1, position: 1, setTypeId: 1, setTypeName: "First set", band: null, incompleteReasonId: null, pageText: "", publicMark: true, lineup: [], segments: [segment(30, "a"), segment(31, "b", { attached }), segment(32, "c")] },
    { id: 21, rev: 1, position: 2, setTypeId: 2, setTypeName: "Second set", band: null, incompleteReasonId: null, pageText: "", publicMark: true, lineup: [], segments: [segment(33, "a"), segment(34, "b")] },
  ],
  setTypes,
  incompleteReasons: [],
  publicHref: null,
  legacy: null,
  ...editShowExtras(),
});

const doc = (attached: EditAttached[] = []) => draftOfData(makeShow(attached));
const keysOf = (d: DraftDoc, setIndex: number) => d.sets[setIndex].segments.map((s) => s.key);

describe("the changes of moved rows", () => {
  it("a row moved to another set changes its set, its place and nothing else", () => {
    const base = doc();
    const work = stepRow(base, "seg-32", 1);
    const changes = buildChanges(base, work, setTypes);
    const moved = changes.find((c) => c.key === "seg-32");
    expect(moved?.edits[0]).toMatchObject({ op: "update", type: "Segment", id: 32, fields: { setId: 21 } });
    expect(changes.filter((c) => c.key !== "seg-32" && c.key !== "seg-33" && c.key !== "seg-34")).toEqual([]);
  });

  it("a setbreak makes a new set and moves the rows into it in the same changeset", () => {
    const base = doc();
    const changes = buildChanges(base, breakBefore(base, "seg-31", setTypes), setTypes);
    const newSet = changes.find((c) => c.kind === "new");
    expect(newSet?.edits[0]).toMatchObject({ op: "create", type: "Set" });
    const move = changes.find((c) => c.key === "seg-31");
    expect(move?.edits[0].fields?.setId).toEqual({ ref: newSet?.key });
    expect(move?.needs).toContain(newSet?.key);
  });
});

describe("joining and deleting sets", () => {
  it("joins a set with the set above: its rows go to the end of that set and the set is deleted", () => {
    const joined = joinWithAbove(doc(), "set-21");
    expect(keysOf(joined, 0)).toEqual(["seg-30", "seg-31", "seg-32", "seg-33", "seg-34"]);
    expect(joined.sets[1].removed).toBe(true);
    expect(liveSets(joined)).toHaveLength(1);
    expect(canJoinAbove(doc(), "set-20")).toBe(false);
    expect(joinWithAbove(doc(), "set-20")).toEqual(doc());
    const changes = buildChanges(doc(), joined, setTypes);
    expect(changes.filter((c) => c.edits[0]?.type === "Segment").map((c) => c.edits[0].fields?.setId)).toEqual([20, 20]);
    const removal = changes.find((c) => c.key === "set-21");
    expect(removal).toMatchObject({ kind: "removed", edits: [{ op: "delete", type: "Set", id: 21, rev: 1 }], needs: ["seg-33", "seg-34"] });
    expect(changes.at(-1)?.key).toBe("set-21");
  });
});

describe("deleting rows at once, with a strip and Undo (HSA-356)", () => {
  const attached: EditAttached[] = [
    { type: "LineupEntry", id: 90, rev: 1 },
    { type: "NoteAttachment", id: 91 },
    { type: "Citation", id: 92, rev: 1 },
    { type: "Citation", id: 93, rev: 1 },
    { type: "Citation", id: 94, rev: 1 },
    { type: "VocalEntry", id: 95, rev: 1 },
  ];
  const each = () => false;

  it("deletes a row with records attached in place; its strip names its number, its title and what went", () => {
    const gone = removeRows(doc(attached), ["seg-31"]);
    expect(keysOf(gone, 0)).toEqual(["seg-30", "seg-31", "seg-32"]);
    const strips = deletedRuns(gone.sets[0], each);
    expect([...strips.keys()]).toEqual(["seg-31"]);
    expect(strips.get("seg-31")).toEqual({
      rows: 1,
      items: [{ key: "seg-31", number: "31", title: "Unknown song" }],
      attached: ["1 vocal entry", "1 lineup entry", "3 citations", "1 note"],
    });
    // The review still lists the deleted row with what goes with it, in one delete.
    const removal = buildChanges(doc(attached), gone, setTypes).find((c) => c.key === "seg-31");
    expect(removal).toMatchObject({ kind: "removed", edits: [{ op: "delete", type: "Segment", id: 31, withParts: true }] });
    expect(removal?.lines.find((l) => l.field === "Also deleted")?.before).toBe("1 vocal entry, 1 lineup entry, 3 citations, 1 note");
  });

  it("Undo puts the row back where it was, with everything that hung from it", () => {
    const before = doc(attached);
    const moved = relocate(removeRows(before, ["seg-31"]), ["seg-32"], { setKey: "set-20", at: { kind: "before", key: "seg-30" } });
    const back = restoreRows(moved, ["seg-31"]);
    expect(keysOf(back, 0)).toEqual(["seg-32", "seg-30", "seg-31"]);
    expect({ ...back.sets[0].segments[2], removed: undefined }).toEqual(before.sets[0].segments[1]);
    expect(buildChanges(before, restoreRows(removeRows(before, ["seg-31"]), ["seg-31"]), setTypes)).toEqual([]);
  });

  it("rows deleted together that sit next to each other share one strip; other deleted rows have their own", () => {
    const gone = removeRows(doc(attached), ["seg-30", "seg-31"]);
    const one = deletedRuns(gone.sets[0], () => true);
    expect([...one.keys()]).toEqual(["seg-30"]);
    expect(one.get("seg-30")?.items.map((i) => `${i.number} · ${i.title}`)).toEqual(["30 · Unknown song", "31 · Unknown song"]);
    expect(deletedRuns(gone.sets[0], each).size).toBe(2);
    // A live row between two deleted rows splits the strip.
    const apart = deletedRuns(removeRows(doc(), ["seg-30", "seg-32"]).sets[0], () => true);
    expect([...apart.keys()]).toEqual(["seg-30", "seg-32"]);
    expect(apart.get("seg-32")?.items[0].number).toBe("32");
  });

  it("a strip names a stored row by its saved number, and a new row by its title only", () => {
    // Rows 1 and 3 deleted one by one: each keeps the number the saved show gives it, not the one it would take back.
    const apart = deletedRuns(removeRows(doc(), ["seg-30", "seg-32"]).sets[0], each);
    expect(apart.get("seg-30")?.items[0].number).toBe("30");
    expect(apart.get("seg-32")?.items[0].number).toBe("32");
    const blank = doc().sets[0].segments[0].values;
    const withNew = addSegment(doc(), "set-20", { kind: "end" }, blank, null);
    const newKey = withNew.sets[0].segments.at(-1)!.key;
    expect(deletedRuns(removeRows(withNew, [newKey]).sets[0], each).get(newKey)?.items[0].number).toBe("");
  });

  it("Undo of the first and of the last row leaves the draft as it was", () => {
    for (const key of ["seg-30", "seg-32"]) {
      const before = doc();
      const back = restoreRows(removeRows(before, [key]), [key]);
      expect(keysOf(back, 0)).toEqual(keysOf(before, 0));
      expect(buildChanges(before, back, setTypes)).toEqual([]);
    }
  });

  it("a new row stays in place as deleted, saves nothing, and comes back with Undo; a new set of new rows just goes", () => {
    const blank = doc().sets[0].segments[0].values;
    const withNew = addSegment(doc(), "set-20", { kind: "end" }, blank, null);
    const newKey = withNew.sets[0].segments.at(-1)!.key;
    const gone = removeRows(withNew, [newKey]);
    expect(keysOf(gone, 0)).toEqual(["seg-30", "seg-31", "seg-32", newKey]);
    expect(buildChanges(doc(), gone, setTypes)).toEqual([]);
    expect(deletedRuns(gone.sets[0], each).get(newKey)).toMatchObject({ rows: 1, attached: [] });
    expect(rowKeys(restoreRows(gone, [newKey]))).toEqual(rowKeys(withNew));
    expect(buildChanges(doc(), restoreRows(gone, [newKey]), setTypes)).toEqual(buildChanges(doc(), withNew, setTypes));
    const newSet = moveToNewSet(withNew, [newKey], 1);
    expect(removeSet(newSet, newSet.sets[2].key).sets).toHaveLength(2);
  });
});

describe("moves read the draft's current order, not its stored keys", () => {
  const runsInto = (d: DraftDoc, key: string) => d.sets.flatMap((s) => s.segments).find((s) => s.key === key)?.values.joinsNext;
  const joined = (d: DraftDoc, setKey: string, key: string) => patchSegment(d, setKey, key, { values: { ...d.sets.flatMap((s) => s.segments).find((s) => s.key === key)!.values, joinsNext: true } });

  it("keeps an unrelated segue, moves twice in a row, and leaves a deleted row in place", () => {
    // A move elsewhere does not clear the segue of a row before a new row.
    const blank = doc().sets[0].segments[0].values;
    const withNew = addSegment(doc(), "set-20", { kind: "end" }, blank, null);
    const newKey = withNew.sets[0].segments.at(-1)!.key;
    const tied = joined(withNew, "set-20", "seg-32");
    expect(runsInto(relocate(tied, ["seg-34"], { setKey: "set-21", at: { kind: "before", key: "seg-33" } }), "seg-32")).toBe(true);
    // A second move before the first row works, and so does a move to just before a new row.
    const twice = relocate(relocate(doc(), ["seg-32"], { setKey: "set-20", at: { kind: "before", key: "seg-30" } }), ["seg-31"], { setKey: "set-20", at: { kind: "before", key: "seg-30" } });
    expect(keysOf(twice, 0)).toEqual(["seg-32", "seg-31", "seg-30"]);
    expect(keysOf(relocate(withNew, ["seg-30"], { setKey: "set-20", at: { kind: "before", key: newKey } }), 0)).toEqual(["seg-31", "seg-32", "seg-30", newKey]);
    // A deleted row stays where it was, so Restore puts it back in its place.
    const gone = removeRows(doc(), ["seg-30"]);
    const moved = relocate(gone, ["seg-32"], { setKey: "set-20", at: { kind: "before", key: "seg-31" } });
    expect(keysOf(restoreRow(moved, "seg-30"), 0)).toEqual(["seg-30", "seg-32", "seg-31"]);
  });

  it("never changes a segue: a move in a medley, out of it, a split and a join leave every joinsNext as it was", () => {
    const flags = (d: DraftDoc) => d.sets.flatMap((s) => s.segments).map((s) => [s.key, s.values.joinsNext] as const).sort();
    // a runs into b, b into c, and b is deleted in the second case.
    const tied = joined(joined(doc(), "set-20", "seg-30"), "set-20", "seg-31");
    const before = flags(tied);
    const within = relocate(tied, ["seg-32"], { setKey: "set-20", at: { kind: "before", key: "seg-31" } });
    expect(flags(within)).toEqual(before);
    expect(flags(relocate(tied, ["seg-31"], { setKey: "set-21", at: { kind: "end" } }))).toEqual(before);
    expect(flags(stepRow(tied, "seg-32", -1))).toEqual(before);
    expect(flags(stepRows(tied, ["seg-31", "seg-32"], -1))).toEqual(before);
    expect(flags(breakBefore(tied, "seg-32", setTypes))).toEqual(before);
    expect(flags(joinWithAbove(tied, "set-21", setTypes))).toEqual(before);
    const gone = removeRows(tied, ["seg-31"]);
    expect(flags(relocate(gone, ["seg-33"], { setKey: "set-20", at: { kind: "before", key: "seg-32" } }))).toEqual(flags(gone));
  });

  it("moves ticked rows as one block and keeps their segue", () => {
    const tied = joined(doc(), "set-20", "seg-31");
    const up = stepRows(tied, ["seg-31", "seg-32"], -1);
    expect(keysOf(up, 0)).toEqual(["seg-31", "seg-32", "seg-30"]);
    expect(runsInto(up, "seg-31")).toBe(true);
    // Across a setbreak: the block goes whole to the end of the set above.
    const across = stepRows(joined(doc(), "set-21", "seg-33"), ["seg-33", "seg-34"], -1);
    expect(keysOf(across, 0)).toEqual(["seg-30", "seg-31", "seg-32", "seg-33", "seg-34"]);
    expect(runsInto(across, "seg-33")).toBe(true);
  });
});
