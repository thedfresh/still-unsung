import { describe, expect, it } from "vitest";
import type { CitedBy } from "@/lib/citations/cite";
import { draftOfData, type DraftDoc } from "./draft";
import { buildChanges } from "./draft-changes";
import { patchEntry, absentAtAll, addGuest, addGuestToAll, addGuestToSet, levelsAbsent, rowEntriesOf, entryOfPerson, guestsOn, isAbsentAt, levelsWith, removePersonFromAll, toggleAbsentAll, wholeSetOf } from "./draft-lineup";
import { joinRun, moveTogether, removeRows, splitRun, ticksTogether } from "./draft-moves";
import { citable, citeEach } from "./draft-panels";
import { addBlankRow } from "./draft-rows";
import type { EditPanel, ShowEditData } from "./edit-types";
import { editSegment, editShowData } from "./test-objects";

// HSA-359: the ticked rows' bar joins them into a run, splits a run, moves them together, sets the
// lineup of every ticked row and cites them all, each in one step. Invented data only.

const panel = (entityId: number): EditPanel => ({ entityId, notes: [], mentions: [], citations: [], facts: { links: [], changes: [] } });
const ids = [30, 31, 32, 33, 34];
const show = (joins: number[] = []): ShowEditData =>
  editShowData({
    status: "TOOK_PLACE",
    band: { id: 5, label: "Band" },
    panels: Object.fromEntries(ids.map((id) => [`seg-${id}`, panel(id)])),
    sets: [
      {
        id: 20,
        rev: 1,
        position: 1,
        setTypeId: 1,
        setTypeName: "Set",
        band: null,
        incompleteReasonId: null,
        pageText: "",
        publicMark: true,
        lineup: [],
        segments: ids.map((id, i) => editSegment({ id, sortKey: String.fromCharCode(97 + i), number: String(i + 1), workId: id, workTitle: `Song ${id}`, joinsNext: joins.includes(id) })),
      },
    ],
  });
const setTypes = [{ id: 1, label: "Set" }];
const instruments = [{ id: 1, label: "Guitar" }];
const bands = [{ id: 5, label: "Band", members: [{ personId: 11, name: "Band Member", instruments: ["Guitar"], instrumentIds: [1] }] }];
const doc = (joins: number[] = []) => draftOfData(show(joins));
const build = (base: DraftDoc, work: DraftDoc) => buildChanges(base, work, setTypes, null, [], instruments, [], bands);
const joinsOf = (d: DraftDoc) => d.sets[0].segments.map((s) => s.values.joinsNext);
const orderOf = (d: DraftDoc) => d.sets[0].segments.map((s) => s.key);
const three = ["seg-31", "seg-32", "seg-33"];

describe("joining ticked rows into a run", () => {
  it("marks each ticked row but the last as running into the next; the last keeps its own value", () => {
    const joined = joinRun(doc(), three);
    expect(joinsOf(joined)).toEqual([false, true, true, false, false]);
    expect(joinsOf(joinRun(doc([33]), three))).toEqual([false, true, true, true, false]);
    // The tick order does not matter: the reading order does.
    expect(joinRun(doc(), ["seg-33", "seg-31", "seg-32"])).toEqual(joined);
  });

  it("saves as one change per row that differs, each a segue update", () => {
    const base = doc();
    const changes = build(base, joinRun(base, three));
    expect(changes.map((c) => c.edits)).toEqual([
      [{ op: "update", type: "Segment", id: 31, rev: 1, fields: { joinsNext: "RUNS_INTO" } }],
      [{ op: "update", type: "Segment", id: 32, rev: 1, fields: { joinsNext: "RUNS_INTO" } }],
    ]);
  });

  it("does nothing when the ticked rows are not next to each other, or only one is ticked", () => {
    expect(ticksTogether(doc(), three)).toBe(true);
    expect(ticksTogether(doc(), ["seg-30", "seg-32", "seg-34"])).toBe(false);
    expect(joinRun(doc(), ["seg-30", "seg-32", "seg-34"])).toEqual(doc());
    expect(joinRun(doc(), ["seg-31"])).toEqual(doc());
  });

  it("joins across a deleted row, as the save takes that row out", () => {
    const gone = removeRows(doc(), ["seg-32"]);
    expect(ticksTogether(gone, ["seg-31", "seg-33", "seg-34"])).toBe(true);
    expect(joinsOf(joinRun(gone, ["seg-31", "seg-33", "seg-34"]))).toEqual([false, true, false, true, false]);
  });
});

describe("splitting a run", () => {
  it("clears the segue on every ticked row; rows with no segue are no change; joining again gives no change", () => {
    const base = doc([30, 31, 32, 33]);
    const split = splitRun(base, three);
    expect(joinsOf(split)).toEqual([true, false, false, false, false]);
    expect(build(base, split).map((c) => c.edits[0].fields)).toEqual([{ joinsNext: "STOPS" }, { joinsNext: "STOPS" }, { joinsNext: "STOPS" }]);
    expect(splitRun(doc(), three)).toEqual(doc());
    expect(build(base, joinRun(splitRun(split, three), [...three, "seg-34"]))).toEqual([]);
  });
});

describe("moving ticked rows together", () => {
  it("moves the other ticked rows right under the first, in order; then they can join", () => {
    const base = doc();
    const moved = moveTogether(base, ["seg-30", "seg-32", "seg-34"]);
    expect(orderOf(moved)).toEqual(["seg-30", "seg-32", "seg-34", "seg-31", "seg-33"]);
    expect(ticksTogether(moved, ["seg-30", "seg-32", "seg-34"])).toBe(true);
    const joined = joinRun(moved, ["seg-30", "seg-32", "seg-34"]);
    expect(joinsOf(joined)).toEqual([true, true, false, false, false]);
    // A move never changes a segue on its own; the run is the join's.
    expect(joinsOf(moved)).toEqual(joinsOf(base));
    expect(moveTogether(base, three)).toEqual(base);
  });
});

describe("the lineup of every ticked row in one step", () => {
  const member = { id: 11, label: "Band Member" };
  const guest = { id: 12, label: "Test Guest" };

  it("adds a guest to each ticked row, with the person's default instruments, and saves one entry per row", () => {
    const base = doc();
    const work = addGuestToAll(base, three, guest, [1]);
    for (const key of three) expect(entryOfPerson(work, key, 12)?.instruments).toEqual([{ instrumentId: 1, id: null }]);
    const created = build(base, work).filter((c) => c.kind === "new");
    expect(created.map((c) => c.title)).toEqual(['Also on "Song 31" (set 1): Test Guest', 'Also on "Song 32" (set 1): Test Guest', 'Also on "Song 33" (set 1): Test Guest']);
    // A row that lists the person already is left.
    expect(addGuestToAll(work, three, guest, [1])).toEqual(work);
  });

  it("marks a member absent on every ticked row, and a second click takes it back on all of them", () => {
    const base = doc();
    const partly = toggleAbsentAll(base, ["seg-31"], member);
    const absent = toggleAbsentAll(partly, three, member);
    expect(absentAtAll(absent, three, 11)).toBe(true);
    expect(build(base, absent).map((c) => c.title)).toEqual(['Not on "Song 31" (set 1): Band Member', 'Not on "Song 32" (set 1): Band Member', 'Not on "Song 33" (set 1): Band Member']);
    const back = toggleAbsentAll(absent, three, member);
    expect(three.some((key) => isAbsentAt(back, key, 11))).toBe(false);
    expect(build(base, back)).toEqual([]);
  });
});

describe("the rest of the ticked rows' lineup (HSA-235)", () => {
  const guest = { id: 12, label: "Test Guest" };
  const other = { id: 13, label: "Other Guest" };
  const none = new Map<string, Set<number>>();

  it("counts the ticked rows that list the person already, and the add leaves those", () => {
    const partly = addGuestToAll(doc(), ["seg-32"], guest, [1]);
    expect(levelsWith(partly, three, 12)).toBe(1);
    const base = doc();
    const work = addGuestToAll(partly, three, guest, [1]);
    expect(levelsWith(work, three, 12)).toBe(3);
    expect(build(base, work).filter((c) => c.kind === "new")).toHaveLength(3);
  });

  it("counts an absent mark apart from a present entry, and the add leaves both", () => {
    const marked = toggleAbsentAll(doc(), ["seg-31"], guest);
    const work = addGuestToAll(addGuestToAll(marked, ["seg-32"], guest, []), three, guest, []);
    expect(levelsWith(marked, three, 12)).toBe(0);
    expect(levelsAbsent(marked, three, 12)).toBe(1);
    expect(levelsWith(work, three, 12)).toBe(2);
    expect(levelsAbsent(work, three, 12)).toBe(1);
    expect(isAbsentAt(work, "seg-31", 12)).toBe(true);
  });

  it("lists the guests of the ticked rows once each, with how many rows list them; a brought member is no guest", () => {
    const work = addGuestToAll(addGuestToAll(doc(), three, guest, []), ["seg-31"], other, []);
    const withMember = addGuestToAll(work, ["seg-31"], { id: 11, label: "Band Member" }, []);
    const brought = new Map(three.map((key) => [key, new Set([11])]));
    expect(guestsOn(withMember, three, brought)).toEqual([
      { id: 12, name: "Test Guest", rows: 3 },
      { id: 13, name: "Other Guest", rows: 1 },
    ]);
    expect(guestsOn(withMember, three, none).map((g) => g.id)).toEqual([12, 13, 11]);
    // An absent mark is no guest.
    expect(guestsOn(toggleAbsentAll(doc(), three, { id: 11, label: "Band Member" }), three, none)).toEqual([]);
  });

  it("removes a person from every ticked row in one step: a new entry is dropped, a stored one saves as a delete", () => {
    const base = doc();
    const work = addGuestToAll(base, three, guest, []);
    expect(build(base, removePersonFromAll(work, three, 12))).toEqual([]);
    // A stored entry on one row: it stays in the draft, marked removed, and the save deletes it.
    const stored: DraftDoc = { ...base, sets: base.sets.map((set) => ({ ...set, segments: set.segments.map((s) => (s.key === "seg-32" ? { ...s, lineup: [{ key: "lu-90", id: 90, rev: 2, personId: 12, personLabel: "Test Guest", absent: false, sings: false, certainty: "CONFIRMED", instruments: [], stored: [], removed: false }] } : s)) })) };
    const removed = removePersonFromAll(addGuestToAll(stored, three, guest, []), three, 12);
    expect(three.map((key) => entryOfPerson(removed, key, 12))).toEqual([undefined, undefined, undefined]);
    expect(build(stored, removed).map((c) => [c.kind, c.edits])).toEqual([["removed", [{ op: "delete", type: "LineupEntry", id: 90, rev: 2, withParts: true }]]]);
    // Another guest, and an absent mark of the same person, stay.
    const mixed = toggleAbsentAll(addGuestToAll(work, ["seg-31"], other, []), ["seg-34"], guest);
    const left = removePersonFromAll(mixed, [...three, "seg-34"], 12);
    expect(entryOfPerson(left, "seg-31", 13)).toBeDefined();
    expect(isAbsentAt(left, "seg-34", 12)).toBe(true);
  });

  it("removes only from the rows that guestsOn counted: a row whose set brings the person is left (two sets)", () => {
    const one = doc();
    const second = { ...one.sets[0], key: "set-21", id: 21, segments: [{ ...one.sets[0].segments[0], key: "seg-40", id: 40, lineup: [] }] };
    const base: DraftDoc = { ...one, sets: [one.sets[0], second] };
    const ticked = ["seg-30", "seg-31", "seg-40"];
    const work = addGuestToAll(base, ticked, guest, []);
    // The second set brings the person, so its row is no guest row.
    const brought = new Map<string, Set<number>>([["seg-40", new Set([12])]]);
    expect(guestsOn(work, ticked, brought)).toEqual([{ id: 12, name: "Test Guest", rows: 2 }]);
    const left = removePersonFromAll(work, ticked, 12, brought);
    expect(entryOfPerson(left, "seg-30", 12)).toBeUndefined();
    expect(entryOfPerson(left, "seg-31", 12)).toBeUndefined();
    expect(entryOfPerson(left, "seg-40", 12)).toBeDefined();
  });

  it("finds the set when the ticked rows are all its rows, and none otherwise", () => {
    const all = ids.map((id) => `seg-${id}`);
    expect(wholeSetOf(doc(), all)).toEqual({ key: "set-20", number: 1 });
    expect(wholeSetOf(doc(), three)).toBeNull();
    // A deleted row and a blank row need no tick.
    const gone = addBlankRow(removeRows(doc(), ["seg-30"]), "set-20", { kind: "end" });
    expect(wholeSetOf(gone, all.slice(1))).toEqual({ key: "set-20", number: 1 });
    expect(wholeSetOf(doc(), [])).toBeNull();
  });

  it("adds the person to the whole set as one set-level entry", () => {
    const base = doc();
    const work = addGuest(base, "set-20", guest, [1]);
    expect(build(base, work).filter((c) => c.kind === "new").map((c) => c.title)).toEqual(["Also at set 1: Test Guest"]);
  });

  it("adds to the whole set and takes off the row entries that say nothing beyond it", () => {
    const all = ids.map((id) => `seg-${id}`);
    const base = doc();
    // Plain entries on all four rows, and one row with its own instrument.
    const rows = addGuestToAll(base, all, guest, [1]);
    const own = patchEntry(rows, "seg-32", entryOfPerson(rows, "seg-32", 12)!.key, { instruments: [{ instrumentId: 2, id: null }], follows: false });
    expect(rowEntriesOf(own, all, 12, [1])).toEqual({ plain: ["seg-30", "seg-31", "seg-33", "seg-34"], own: ["seg-32"] });
    const work = addGuestToSet(own, "set-20", all, guest, [1]);
    expect(entryOfPerson(work, "set-20", 12)).toBeDefined();
    expect(all.map((key) => entryOfPerson(work, key, 12) !== undefined)).toEqual([false, false, true, false, false]);
    // All plain: only the set entry is left, so the save is one entry.
    const plainWork = addGuestToSet(rows, "set-20", all, guest, [1]);
    expect(all.some((key) => entryOfPerson(plainWork, key, 12))).toBe(false);
    expect(build(base, plainWork).filter((c) => c.kind === "new").map((c) => c.title)).toEqual(["Also at set 1: Test Guest"]);
  });
});

describe("citing every ticked row at once", () => {
  const by: CitedBy = { sourceId: 7, recordingId: null, contributorId: null, label: 'source "Test Tape"' };
  const values = { by, place: "side A", citedOn: "", excerpt: "", note: "" };

  it("adds the same citation of one fact to each ticked row, each its own create", () => {
    const base = doc();
    const work = citeEach(base, three, "SEGMENT_JOIN", values);
    const edits = build(base, work).map((c) => c.edits);
    expect(edits).toEqual([30 + 1, 30 + 2, 30 + 3].map((entityId) => [{ op: "create", type: "Citation", fields: { entityId, aspect: "SEGMENT_JOIN", sourceId: 7, place: "side A", note: null } }]));
  });

  it("cites the whole row, and leaves a new row out: a citation hangs from a saved record", () => {
    const withNew = addBlankRow(doc(), "set-20", { kind: "end" });
    const newKey = withNew.sets[0].segments.at(-1)!.key;
    expect(citable(withNew, [...three, newKey])).toEqual(three);
    const work = citeEach(withNew, [...three, newKey], null, values);
    expect(three.map((key) => work.panels[key].citations.map((c) => c.aspect))).toEqual([[null], [null], [null]]);
    expect(work.panels[newKey]).toBeUndefined();
  });

  it("adds nothing when a row already has the same live citation, and returns the doc when every row is left", () => {
    const base = doc();
    const once = citeEach(base, three, "SEGMENT_JOIN", values);
    // The same source found via another one is another citation (item 201).
    expect(citeEach(once, three, "SEGMENT_JOIN", { ...values, by: { ...values.by, viaSourceId: 41 } })).not.toBe(once);
    expect(citeEach(once, three, "SEGMENT_JOIN", { ...values, place: " side A " })).toBe(once);
    // A row with the citation already gets no second one; the others get theirs.
    const partly = citeEach(base, ["seg-31"], "SEGMENT_JOIN", values);
    const work = citeEach(partly, three, "SEGMENT_JOIN", values);
    expect(three.map((key) => work.panels[key].citations.length)).toEqual([1, 1, 1]);
    // Another fact, source or place is a different citation.
    const more = citeEach(citeEach(once, three, null, values), three, "SEGMENT_JOIN", { ...values, place: "side B" });
    expect(three.map((key) => more.panels[key].citations.length)).toEqual([3, 3, 3]);
  });

  it("does not count a removed stored citation as already there", () => {
    const base = doc();
    const once = citeEach(base, ["seg-31"], "SEGMENT_JOIN", values);
    const stored = { ...once, panels: { ...once.panels, "seg-31": { ...once.panels["seg-31"], citations: once.panels["seg-31"].citations.map((c) => ({ ...c, id: 5, removed: true })) } } };
    expect(citeEach(stored, ["seg-31"], "SEGMENT_JOIN", values).panels["seg-31"].citations.filter((c) => !c.removed)).toHaveLength(1);
  });
});
