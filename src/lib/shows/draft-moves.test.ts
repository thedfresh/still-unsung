import { describe, expect, it } from "vitest";
import { draftOfData, editsOf, type DraftDoc } from "./draft";
import { buildChanges } from "./draft-changes";
import {
  breakBefore,
  canBreakBefore,
  canStep,
  headsOf,
  moveToNewSet,
  relocate,
  removeRows,
  restoreRow,
  rowKeys,
  stepRow,
  stepRows,
  summarizeRemoval,
} from "./draft-moves";
import { rebaseAfterSave } from "./draft-rebase";
import type { EditAttached, EditSegment, ShowEditData } from "./edit-types";

const segment = (id: number, sortKey: string, extra: Partial<EditSegment> = {}): EditSegment => ({
  id,
  rev: 1,
  parentId: null,
  sortKey,
  depth: 0,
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
  guests: [],
  leadSinger: null,
  lyrics: { passages: [], motifs: [], newWords: [] },
  attached: [],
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
  sets: [
    { id: 20, rev: 1, position: 1, setTypeId: 1, setTypeName: "First set", segments: [segment(30, "a"), segment(31, "b", { attached }), segment(32, "c")] },
    { id: 21, rev: 1, position: 2, setTypeId: 2, setTypeName: "Second set", segments: [segment(33, "a"), segment(34, "b")] },
  ],
  notes: [],
  setTypes,
  publicHref: null,
});

const doc = (attached: EditAttached[] = []) => draftOfData(makeShow(attached));
const keysOf = (d: DraftDoc, setIndex: number) => d.sets[setIndex].segments.map((s) => s.key);

describe("moving rows", () => {
  it("steps a row up and down inside its set", () => {
    const d = stepRow(doc(), "seg-31", -1);
    expect(keysOf(d, 0)).toEqual(["seg-31", "seg-30", "seg-32"]);
    expect(keysOf(stepRow(d, "seg-31", 1), 0)).toEqual(["seg-30", "seg-31", "seg-32"]);
  });

  it("crosses into the next set past the last row, and back past the first", () => {
    const down = stepRow(doc(), "seg-32", 1);
    expect(keysOf(down, 0)).toEqual(["seg-30", "seg-31"]);
    expect(keysOf(down, 1)).toEqual(["seg-32", "seg-33", "seg-34"]);
    const up = stepRow(doc(), "seg-33", -1);
    expect(keysOf(up, 0)).toEqual(["seg-30", "seg-31", "seg-32", "seg-33"]);
  });

  it("cannot step past the first row of the first set or the last of the last", () => {
    expect(canStep(doc(), "seg-30", -1)).toBe(false);
    expect(canStep(doc(), "seg-34", 1)).toBe(false);
    expect(stepRow(doc(), "seg-30", -1)).toEqual(doc());
  });

  it("moves ticked rows together and keeps their order, even when one is stuck", () => {
    const d = stepRows(doc(), ["seg-30", "seg-31"], -1);
    expect(keysOf(d, 0)).toEqual(["seg-30", "seg-31", "seg-32"]);
    const down = stepRows(doc(), ["seg-31", "seg-32"], 1);
    expect(keysOf(down, 0)).toEqual(["seg-30"]);
    expect(keysOf(down, 1)).toEqual(["seg-31", "seg-32", "seg-33", "seg-34"]);
  });

  it("relocates ticked rows with their children, in order, and refuses a drop inside the moved rows", () => {
    const nested = doc();
    nested.sets[0].segments[2] = { ...nested.sets[0].segments[2], parentKey: "seg-31" };
    const moved = relocate(nested, ["seg-31", "seg-30"], { setKey: nested.sets[1].key, at: { kind: "before", key: "seg-34" } });
    expect(keysOf(moved, 1)).toEqual(["seg-33", "seg-30", "seg-31", "seg-32", "seg-34"]);
    expect(moved.sets[1].segments.find((s) => s.key === "seg-32")?.parentKey).toBe("seg-31");
    expect(relocate(nested, ["seg-31"], { setKey: nested.sets[0].key, at: { kind: "after", key: "seg-32" } })).toBe(nested);
    expect(headsOf(nested, ["seg-31", "seg-32"]).map((h) => h.segment.key)).toEqual(["seg-31"]);
  });

  it("splits a set at a setbreak, and sends ticked rows to a new set", () => {
    expect(canBreakBefore(doc(), "seg-30")).toBe(false);
    const split = breakBefore(doc(), "seg-31", 2);
    expect(split.sets.map((s) => keysOf(split, split.sets.indexOf(s)))).toEqual([["seg-30"], ["seg-31", "seg-32"], ["seg-33", "seg-34"]]);
    expect(split.sets[1].id).toBeNull();
    const fresh = moveToNewSet(doc(), ["seg-30", "seg-34"], 2);
    expect(keysOf(fresh, 2)).toEqual(["seg-30", "seg-34"]);
  });
});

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
    const changes = buildChanges(base, breakBefore(base, "seg-31", 2), setTypes);
    const newSet = changes.find((c) => c.kind === "new");
    expect(newSet?.edits[0]).toMatchObject({ op: "create", type: "Set" });
    const move = changes.find((c) => c.key === "seg-31");
    expect(move?.edits[0].fields?.setId).toEqual({ ref: newSet?.key });
    expect(move?.needs).toContain(newSet?.key);
  });

  it("a set that goes between stored sets gets its place by order", () => {
    const base = doc();
    const changes = buildChanges(base, breakBefore(base, "seg-31", 2), setTypes);
    const positions = changes.flatMap((c) => c.edits).filter((e) => e.type === "Set").map((e) => e.fields?.position);
    expect(positions).toContain(2);
    expect(changes.find((c) => c.key === "set-21")?.edits[0].fields?.position).toBe(3);
  });
});

describe("deleting rows", () => {
  it("drops a new row at once and marks a stored row removed", () => {
    const withNew = relocate(doc(), [], { setKey: "set-20", at: { kind: "end" } });
    expect(removeRows(withNew, ["seg-30"]).sets[0].segments.find((s) => s.key === "seg-30")?.removed).toBe(true);
    expect(rowKeys(removeRows(withNew, ["seg-30"]))).not.toContain("seg-30");
  });

  it("deletes a container with its children and numbers the rest again", () => {
    const nested = doc();
    nested.sets[0].segments[2] = { ...nested.sets[0].segments[2], parentKey: "seg-31" };
    const gone = removeRows(nested, ["seg-31"]);
    expect(rowKeys(gone)).toEqual(["seg-30", "seg-33", "seg-34"]);
    const changes = buildChanges(nested, gone, setTypes);
    const parent = changes.find((c) => c.key === "seg-31");
    expect(parent?.needs).toEqual(["seg-32"]);
    expect(rowKeys(restoreRow(gone, "seg-31"))).toEqual(rowKeys(nested));
    expect(buildChanges(nested, restoreRow(gone, "seg-31"), setTypes)).toEqual([]);
  });

  it("lists what hangs from the rows and deletes it in the same changeset, before the row", () => {
    const attached: EditAttached[] = [
      { type: "PortionEntry", id: 501, rev: 2 },
      { type: "Appearance", id: 502, rev: 1 },
      { type: "LineupEntry", id: 503, rev: 1 },
      { type: "Citation", id: 504, rev: 1 },
      { type: "NoteAttachment", id: 505 },
      { type: "Note", id: 506, rev: 3 },
    ];
    const base = doc(attached);
    expect(summarizeRemoval(base, ["seg-31"])).toEqual({ rows: 1, attached: ["2 lyrics entries", "1 lineup entry", "1 citation", "1 note"] });
    const changes = buildChanges(base, removeRows(base, ["seg-31"]), setTypes);
    expect(changes).toHaveLength(1);
    expect(changes[0].kind).toBe("removed");
    const edits = editsOf(changes, new Set(["seg-31"]));
    // Attachments first, then the rest from the last listed to the first (what hangs lower goes first), notes, the row.
    expect(edits.map((e) => e.type)).toEqual(["NoteAttachment", "Citation", "LineupEntry", "Appearance", "PortionEntry", "Note", "Segment"]);
    expect(edits.at(-1)).toEqual({ op: "delete", type: "Segment", id: 31, rev: 1 });
    expect(edits[0]).toEqual({ op: "delete", type: "NoteAttachment", id: 505 });
    expect(changes[0].lines.some((l) => l.field === "Also deleted")).toBe(true);
  });

  it("deletes the records under a lineup entry before the entry, and words them as one phrase", () => {
    const attached = [
      { type: "LineupEntry", id: 1, rev: 1 },
      { type: "LineupEntry", id: 2, rev: 1 },
      { type: "LineupInstrument", id: 11 },
      { type: "LineupInstrument", id: 12 },
      { type: "LineupInstrument", id: 21 },
    ];
    const base = doc(attached);
    expect(summarizeRemoval(base, ["seg-31"]).attached).toEqual(["2 lineup entries with 3 instruments"]);
    const edits = editsOf(buildChanges(base, removeRows(base, ["seg-31"]), setTypes), new Set(["seg-31"]));
    const types = edits.map((e) => e.type);
    expect(types.slice(0, 3)).toEqual(["LineupInstrument", "LineupInstrument", "LineupInstrument"]);
    expect(types.slice(3)).toEqual(["LineupEntry", "LineupEntry", "Segment"]);
  });

  it("drops a deleted row from the draft after a partial save", () => {
    const base = doc();
    const work = removeRows(base, ["seg-31", "seg-30"]);
    const changes = buildChanges(base, work, setTypes);
    const fresh = makeShow();
    fresh.sets[0].segments = fresh.sets[0].segments.filter((s) => s.id !== 31);
    const next = rebaseAfterSave(base, work, changes, new Set(["seg-31"]), fresh);
    expect(next?.work.sets[0].segments.map((s) => s.key)).toEqual(["seg-30", "seg-32"]);
    expect(next?.work.sets[0].segments[0].removed).toBe(true);
    expect(next?.base.sets[0].segments.map((s) => s.key)).toEqual(["seg-30", "seg-32"]);
  });
});
