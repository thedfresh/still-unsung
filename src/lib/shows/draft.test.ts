import { describe, expect, it } from "vitest";
import { describeStaleness, draftOfData, editsOf, marksOf, numberSegments, staleSince, toggleChange, type DraftDoc } from "./draft";
import { buildChanges } from "./draft-changes";
import { addBill, addNote, addSegment, addSet, moveBill, moveSegment, nestSegment, patchBill, patchNote, patchSegment, removeBill, removeNote, unnestSegment } from "./draft-ops";
import { rebaseAfterSave } from "./draft-rebase";
import { BLANK_SEGMENT, parsePlacement } from "./edit-edits";
import type { EditSegment, ShowEditData } from "./edit-types";

const segment = (id: number, sortKey: string, parentId: number | null = null, summary: string | null = null): EditSegment => ({
  id,
  rev: 1,
  parentId,
  sortKey,
  depth: parentId === null ? 0 : 1,
  number: String(id),
  workId: null,
  workTitle: null,
  delivery: null,
  extent: "COMPLETE",
  joinsNext: false,
  portionNote: null,
  summary,
  workDefaultDelivery: null,
  cutAtStart: false,
  cutAtEnd: false,
  hasGaps: false,
  guests: [],
  leadSinger: null,
  lyrics: { passages: [], motifs: [], newWords: [] },
  attached: [],
});

const setTypes = [
  { id: 1, label: "First set" },
  { id: 2, label: "Encore" },
];

const show: ShowEditData = {
  id: 1,
  rev: 3,
  title: "Test show",
  defaultWorkKindId: 7,
  year: 1980,
  month: 11,
  day: 14,
  dateAsWritten: null,
  place: null,
  placeNameId: null,
  billedAs: null,
  band: null,
  status: "TOOK_PLACE",
  bill: [
    { id: 10, rev: 1, position: 1, role: "HEADLINER", certainty: "CONFIRMED", actName: "Band A", actHref: null },
    { id: 11, rev: 2, position: 2, role: "OPENER", certainty: "PROBABLE", actName: "Band B", actHref: null },
  ],
  sets: [
    { id: 20, rev: 1, position: 1, setTypeId: 1, setTypeName: "First set", band: null, incompleteReasonId: null, segments: [segment(30, "a"), segment(31, "b"), segment(32, "c")] },
  ],
  notes: [{ noteId: 40, noteRev: 1, attachmentId: 41, body: "A remark.", isPublic: false, alsoAttachedTo: 0 }],
  setTypes,
  incompleteReasons: [],
  publicHref: null,
  legacy: null,
};

const base = draftOfData(show);
const changesOf = (work: DraftDoc) => buildChanges(base, work, setTypes);

describe("a kept draft that is out of date", () => {
  const seg = (rev: number, id: number) => ({ ...segment(id, "x"), rev });
  const later = (change: Partial<ShowEditData>) => draftOfData({ ...show, ...change });

  it("finds nothing when the stored show is the same", () => {
    expect(staleSince(base, later({}))).toBeNull();
  });

  it("counts each record that changed, was added or was removed", () => {
    const sets = [{ ...show.sets[0], segments: [seg(2, 30), segment(31, "b"), segment(33, "d")] }];
    const stale = staleSince(base, later({ rev: 4, sets }));
    expect(stale).toEqual({ show: true, bill: 0, sets: 0, segments: 3, notes: 0 });
    expect(describeStaleness(stale!)).toBe("3 segments and the show changed since this draft began");
  });

  it("names a bill entry and a note", () => {
    const stale = staleSince(base, later({ bill: [show.bill[0]], notes: [{ ...show.notes[0], noteRev: 2 }] }));
    expect(describeStaleness(stale!)).toBe("1 bill entry and 1 note changed since this draft began");
  });
});

describe("a draft with no edit", () => {
  it("has no change and no edit", () => {
    expect(changesOf(base)).toEqual([]);
  });
});

describe("the show fields", () => {
  it("sends only the fields that changed, with the rev the draft started from", () => {
    const work = { ...base, show: { ...base.show, fields: { ...base.show.fields, day: "", billedAs: " Flyer " } } };
    const [change] = changesOf(work);
    expect(change.edits).toEqual([{ op: "update", type: "Show", id: 1, rev: 3, fields: { dateDay: null, billedAs: "Flyer" } }]);
    expect(change.lines.map((l) => l.field)).toEqual(["Date", "Billed as"]);
  });
  it("reports a day without a month", () => {
    const work = { ...base, show: { ...base.show, fields: { ...base.show.fields, month: "", day: "3" } } };
    expect(changesOf(work)[0].error).toBe("Enter the month too, or clear the day.");
  });
  it("needs a place name when the place changes", () => {
    const work = { ...base, show: { ...base.show, fields: { ...base.show.fields, placeId: 5, placeNameId: null } } };
    expect(changesOf(work)[0].error).toBe("Pick one of the place's names.");
  });
  it("makes no change when a field is typed and then put back", () => {
    const typed = { ...base, show: { ...base.show, fields: { ...base.show.fields, billedAs: "x" } } };
    expect(changesOf({ ...typed, show: base.show })).toEqual([]);
  });
});

describe("the bill", () => {
  it("adds an entry at the end, with the act and the next position", () => {
    const work = addBill(base, { kind: "band", id: 7 }, "Band C", "CO_BILL", "POSSIBLE");
    const [change] = changesOf(work);
    expect(change).toMatchObject({ kind: "new" });
    expect(change.edits).toEqual([
      { op: "create", type: "BillEntry", fields: { showId: 1, position: 3, role: "CO_BILL", certainty: "POSSIBLE", actBandId: 7 } },
    ]);
  });
  it("moves an entry by swapping the positions of two neighbours", () => {
    const changes = changesOf(moveBill(base, "bill-11", -1));
    expect(changes.map((c) => c.edits[0])).toEqual([
      { op: "update", type: "BillEntry", id: 11, rev: 2, fields: { position: 1 } },
      { op: "update", type: "BillEntry", id: 10, rev: 1, fields: { position: 2 } },
    ]);
    expect(changes[0].lines).toEqual([{ field: "Place on the bill", before: "2", after: "1" }]);
  });
  it("renumbers when two entries share a position", () => {
    const same = draftOfData({ ...show, bill: show.bill.map((b) => ({ ...b, position: 1 })) });
    const changes = buildChanges(same, moveBill(same, "bill-11", -1), setTypes);
    expect(changes.map((c) => c.edits[0].fields)).toEqual([{ position: 2 }]);
  });
  it("marks a removed entry and drops a new one", () => {
    expect(marksOf(changesOf(removeBill(base, "bill-10"))).get("bill-10")).toBe("removed");
    const added = addBill(base, { kind: "person", id: 8 }, "Person", "OPENER", "CONFIRMED");
    expect(changesOf(removeBill(added, "bill-new1"))).toEqual([]);
    expect(removeBill(removeBill(base, "bill-10"), "bill-10", false)).toEqual(base);
  });
  it("changes role and certainty with the rev of the stored entry", () => {
    const [change] = changesOf(patchBill(base, "bill-11", { role: "CO_BILL" }));
    expect(change.edits).toEqual([{ op: "update", type: "BillEntry", id: 11, rev: 2, fields: { role: "CO_BILL" } }]);
    expect(change.lines).toEqual([{ field: "Role", before: "Opener", after: "Co-bill" }]);
  });
});

describe("segments", () => {
  const set = (doc: DraftDoc) => doc.sets[0];
  it("moves a segment by changing only its own sort key", () => {
    const [change] = changesOf(moveSegment(base, "set-20", "seg-32", -1));
    expect(change.edits).toHaveLength(1);
    const fields = change.edits[0].fields as { sortKey: string };
    expect(change.edits[0]).toMatchObject({ op: "update", type: "Segment", id: 32, rev: 1 });
    expect(fields.sortKey > "a" && fields.sortKey < "b").toBe(true);
  });
  it("does not move past an end", () => {
    expect(moveSegment(base, "set-20", "seg-30", -1)).toEqual(base);
  });
  it("places a new segment after another one, with a key between the neighbours and a ref", () => {
    const work = addSegment(base, "set-20", parsePlacement("after:seg-30"), { ...BLANK_SEGMENT, summary: "new" }, null);
    expect(set(work).segments.map((s) => s.key)).toEqual(["seg-30", "seg-new1", "seg-31", "seg-32"]);
    const [change] = changesOf(work);
    expect(change.kind).toBe("new");
    const edit = change.edits[0];
    expect(edit).toMatchObject({ op: "create", type: "Segment", ref: "seg-new1" });
    const fields = edit.fields as { setId: number; sortKey: string; summary: string };
    expect([fields.setId, fields.summary]).toEqual([20, "new"]);
    expect(fields.sortKey > "a" && fields.sortKey < "b").toBe(true);
  });
  it("nests and unnests with the parent and the number", () => {
    const nested = nestSegment(base, "set-20", "seg-31");
    expect(numberSegments(set(nested).segments).get("seg-31")).toEqual({ depth: 1, number: "1.1" });
    const [change] = changesOf(nested);
    expect(change.edits[0].fields).toMatchObject({ parentId: 30 });
    expect(changesOf(unnestSegment(nested, "set-20", "seg-31"))).toEqual([]);
  });
  it("moves a container with its children", () => {
    const nested = nestSegment(base, "set-20", "seg-31");
    const moved = moveSegment(nested, "set-20", "seg-30", 1);
    expect(set(moved).segments.map((s) => s.key)).toEqual(["seg-32", "seg-30", "seg-31"]);
  });
  it("refuses a summary over 300 characters", () => {
    const work = patchSegment(base, "set-20", "seg-30", { values: { ...BLANK_SEGMENT, summary: "x".repeat(301) } });
    expect(changesOf(work)[0].error).toContain("at most 300");
  });
  it("drops extent and portion for a spoken segment", () => {
    const work = addSegment(base, "set-20", { kind: "end" }, { ...BLANK_SEGMENT, delivery: "SPOKEN", extent: "PARTIAL", portionNote: "x" }, null);
    const fields = changesOf(work)[0].edits[0].fields as Record<string, unknown>;
    expect([fields.delivery, fields.extent, fields.portionNote]).toEqual(["SPOKEN", undefined, undefined]);
  });
});

describe("sets and notes", () => {
  it("makes a new segment in a new set point at the set with a ref, and need it", () => {
    const withSet = addSet(base, 2);
    const work = addSegment(withSet, "set-new1", { kind: "end" }, { ...BLANK_SEGMENT, summary: "in new set" }, null);
    const changes = changesOf(work);
    expect(changes.map((c) => c.key)).toEqual(["set-new1", "seg-new2"]);
    expect(changes[0].edits[0]).toMatchObject({ op: "create", type: "Set", ref: "set-new1", fields: { showId: 1, position: 2, setTypeId: 2 } });
    expect(changes[1].edits[0].fields).toMatchObject({ setId: { ref: "set-new1" } });
    expect(changes[1].needs).toEqual(["set-new1"]);
  });
  it("adds a note with its link in one change, and edits and removes stored notes", () => {
    const [added] = changesOf(addNote(base, "New remark.", true));
    expect(added.edits.map((e) => e.type)).toEqual(["Note", "NoteAttachment"]);
    expect(added.edits[1].fields).toEqual({ noteId: { ref: "note-new1" }, entityId: 1 });
    const [edited] = changesOf(patchNote(base, "note-41", { body: "Changed." }));
    expect(edited.edits).toEqual([{ op: "update", type: "Note", id: 40, rev: 1, fields: { body: "Changed." } }]);
    const [removed] = changesOf(removeNote(base, "note-41"));
    expect(removed.edits).toEqual([
      { op: "delete", type: "NoteAttachment", id: 41 },
      { op: "delete", type: "Note", id: 40, rev: 1 },
    ]);
  });
  it("keeps a note that another record uses", () => {
    const shared = draftOfData({ ...show, notes: [{ ...show.notes[0], alsoAttachedTo: 2 }] });
    const [removed] = buildChanges(shared, removeNote(shared, "note-41"), setTypes);
    expect(removed.edits).toEqual([{ op: "delete", type: "NoteAttachment", id: 41 }]);
  });
});

describe("ticks", () => {
  it("brings what a change needs and drops what needs it", () => {
    const work = addSegment(addSet(base, 1), "set-new1", { kind: "end" }, BLANK_SEGMENT, null);
    const changes = changesOf(work);
    const all = new Set(changes.map((c) => c.key));
    const withoutSet = toggleChange(changes, all, "set-new1", false);
    expect([...withoutSet]).toEqual([]);
    expect([...toggleChange(changes, new Set(), "seg-new2", true)].sort()).toEqual(["seg-new2", "set-new1"]);
    expect(editsOf(changes, new Set(["set-new1"]))).toHaveLength(1);
  });
});

describe("after a save", () => {
  it("keeps the unticked changes and the old version of their records", () => {
    const work = patchNote(patchBill(base, "bill-11", { role: "CO_BILL" }), "note-41", { body: "Changed." });
    const changes = changesOf(work);
    // The bill change saved: the stored entry now has version 3.
    const fresh: ShowEditData = { ...show, bill: [show.bill[0], { ...show.bill[1], rev: 3, role: "CO_BILL" }] };
    const next = rebaseAfterSave(base, work, changes, new Set(["bill-11"]), fresh)!;
    expect(next.base.bill[1]).toMatchObject({ rev: 3, role: "CO_BILL" });
    const left = buildChanges(next.base, next.work, setTypes);
    expect(left.map((c) => c.key)).toEqual(["note-41"]);
    expect(left[0].edits[0]).toMatchObject({ id: 40, rev: 1 });
  });
  it("gives a saved new record its stored identity and keeps an unsaved new one", () => {
    const withBill = addBill(base, { kind: "band", id: 7 }, "Band C", "OPENER", "CONFIRMED");
    const work = addNote(withBill, "Later.", false);
    const changes = changesOf(work);
    const fresh: ShowEditData = {
      ...show,
      bill: [...show.bill, { id: 12, rev: 1, position: 3, role: "OPENER", certainty: "CONFIRMED", actName: "Band C", actHref: null }],
    };
    const next = rebaseAfterSave(base, work, changes, new Set(["bill-new1"]), fresh)!;
    expect(next.work.bill.map((e) => e.key)).toEqual(["bill-10", "bill-11", "bill-12"]);
    const left = buildChanges(next.base, next.work, setTypes);
    expect(left.map((c) => c.key)).toEqual(["note-new2"]);
  });
  it("starts again from the stored show when everything saved", () => {
    const work = patchBill(base, "bill-11", { role: "CO_BILL" });
    const fresh: ShowEditData = { ...show, bill: [show.bill[0], { ...show.bill[1], rev: 3, role: "CO_BILL" }] };
    const next = rebaseAfterSave(base, work, changesOf(work), new Set(["bill-11"]), fresh)!;
    expect(buildChanges(next.base, next.work, setTypes)).toEqual([]);
  });
  it("gives up when the stored records do not match what saved", () => {
    const work = addBill(patchNote(base, "note-41", { body: "x" }), { kind: "band", id: 7 }, "Band C", "OPENER", "CONFIRMED");
    expect(rebaseAfterSave(base, work, changesOf(work), new Set(["bill-new1"]), show)).toBeNull();
  });
});
