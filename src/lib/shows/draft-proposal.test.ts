import { describe, expect, it } from "vitest";
import type { ProposedRecord } from "@/lib/data/changes/pending";
import { draftOfData, type DraftDoc } from "./draft";
import { buildChanges } from "./draft-changes";
import { copyProposal, settleConflict } from "./draft-proposal";
import type { EditBillEntry, EditSegment, ShowEditData } from "./edit-types";
import { editSegment, editShowData, editShowExtras } from "./test-objects";

// HSA-395: an agent's proposal copied into the curator's draft. Invented data only.

const SET_TYPES = [{ id: 1, label: "Set" }];
const lark = editSegment({ id: 30, sortKey: "a", workId: 4, workTitle: "Lark" });
const plover = editSegment({ id: 31, sortKey: "b", workId: 5, workTitle: "Plover" });

/** The invented show 1 with one set of two rows; `eventName` and the rows as given. */
function show(over: { eventName?: string | null; rev?: number; segments?: EditSegment[]; bill?: EditBillEntry[] } = {}): ShowEditData {
  return editShowData({
    status: "TOOK_PLACE",
    rev: over.rev ?? 1,
    ...editShowExtras({ eventName: over.eventName ?? null }),
    bill: over.bill ?? [],
    sets: [{ id: 20, rev: 1, position: 1, setTypeId: 1, setTypeName: "Set", band: null, incompleteReasonId: null, pageText: "", publicMark: true, lineup: [], segments: over.segments ?? [lark, plover] }],
  });
}

/** The agent's proposal, as the trial run leaves the show: a new event name, a new row "Swift" after "Lark" (trial ID 900), "Plover" deleted. */
const before = show();
const after = show({ eventName: "Invented Fest", rev: 2, segments: [lark, editSegment({ id: 900, sortKey: "am", workId: 6, workTitle: "Swift" })] });
const records: ProposedRecord[] = [
  { op: "update", type: "Show", id: 1, label: "Show 1980-01-02", parent: {} },
  { op: "create", type: "Segment", id: 900, label: "Swift", parent: { setId: 20, sortKey: "am" } },
  { op: "delete", type: "Segment", id: 31, label: "Plover", parent: { setId: 20 } },
];

const patchShow = (doc: DraftDoc, fields: Partial<DraftDoc["show"]["fields"]>): DraftDoc => ({ ...doc, show: { ...doc.show, fields: { ...doc.show.fields, ...fields } } });
const changesOf =(base: DraftDoc, work: DraftDoc) => buildChanges(base, work, SET_TYPES);
const rows = (doc: DraftDoc) => doc.sets[0].segments.map((s) => [s.key, s.workLabel, s.removed ?? false]);

function copied(base: DraftDoc, work: DraftDoc) {
  const result = copyProposal(base, work, before, after, records);
  if (!result.ok) throw new Error(result.reasons.join(" "));
  return result;
}

describe("copy an agent's proposal into an empty draft (HSA-395)", () => {
  it("makes the proposal's edits the draft's own, with no conflict", () => {
    const base = draftOfData(before);
    const { work, conflicts } = copied(base, base);
    expect(conflicts).toBe(0);
    expect(work.conflicts).toBeUndefined();
    expect(work.show.fields.eventName).toBe("Invented Fest");
    // The new row is a new row of the draft, in its place; the deleted row is marked removed.
    expect(rows(work)).toEqual([
      ["seg-30", "Lark", false],
      ["seg-new1", "Swift", false],
      ["seg-31", "Plover", true],
    ]);
    expect(work.sets[0].segments[1]).toMatchObject({ id: null, rev: 0 });
    expect(work.seq).toBe(1);

    const changes = changesOf(base, work);
    expect(changes.map((c) => [c.key, c.kind])).toEqual([
      ["show", "changed"],
      ["seg-new1", "new"],
      ["seg-31", "removed"],
    ]);
    // The update carries the version the draft read, so the save's version check still holds.
    expect(changes[0].edits[0]).toMatchObject({ op: "update", type: "Show", id: 1, rev: 1, fields: { eventName: "Invented Fest" } });
    expect(changes[1].edits.at(-1)).toMatchObject({ op: "create", type: "Segment", fields: { setId: 20, workId: 6 } });
  });

  it("gives a new bill row the act the proposal names", () => {
    const act: EditBillEntry = { id: 700, rev: 1, position: 1, role: "HEADLINER", certainty: "CONFIRMED", actBandId: 12, actPersonId: null, actName: "Invented Band", actHref: null, pageText: "", publicMark: true };
    const result = copyProposal(draftOfData(before), draftOfData(before), before, show({ bill: [act] }), [{ op: "create", type: "BillEntry", id: 700, label: "Invented Band", parent: { showId: 1 } }]);
    if (!result.ok) throw new Error(result.reasons.join(" "));
    expect(result.work.bill).toEqual([expect.objectContaining({ key: "bill-new1", id: null, act: { kind: "band", id: 12 } })]);
    expect(changesOf(draftOfData(before), result.work)[0].edits[0]).toMatchObject({ op: "create", type: "BillEntry", fields: { actBandId: 12, role: "HEADLINER" } });
  });
});

describe("copy an agent's proposal into an open draft (HSA-395)", () => {
  it("keeps the draft's own value where both changed it, as a conflict, and takes the rest", () => {
    const base = draftOfData(before);
    const mine = patchShow(base, { eventName: "My own name" });
    const { work, conflicts } = copied(base, mine);
    expect(conflicts).toBe(1);
    expect(work.conflicts).toEqual([{ key: "show", theirs: [{ path: ["fields", "eventName"], value: "Invented Fest" }] }]);
    expect(work.show.fields.eventName).toBe("My own name");
    expect(rows(work).map(([key]) => key)).toEqual(["seg-30", "seg-new1", "seg-31"]);

    // Settled both ways: the agent's value, or the draft's own. Either way the conflict goes.
    const theirs = settleConflict(work, "show", "theirs");
    expect(theirs.show.fields.eventName).toBe("Invented Fest");
    expect(theirs.conflicts).toBeUndefined();
    const kept = settleConflict(work, "show", "mine");
    expect(kept.show.fields.eventName).toBe("My own name");
    expect(kept.conflicts).toBeUndefined();
  });

  it("makes no conflict where the draft made the same change", () => {
    const base = draftOfData(before);
    const { work, conflicts } = copied(base, patchShow(base, { eventName: "Invented Fest" }));
    expect(conflicts).toBe(0);
    expect(work.show.fields.eventName).toBe("Invented Fest");
  });

  it("keeps a row the draft changed and the proposal deletes, as a conflict; taking the agent's removes it", () => {
    const base = draftOfData(before);
    const mine: DraftDoc = { ...base, sets: [{ ...base.sets[0], segments: base.sets[0].segments.map((s) => (s.key === "seg-31" ? { ...s, values: { ...s.values, summary: "My note" } } : s)) }] };
    const { work } = copied(base, mine);
    expect(work.conflicts).toEqual([{ key: "seg-31", theirs: [{ path: ["removed"], value: true }] }]);
    expect(work.sets[0].segments.find((s) => s.key === "seg-31")!.removed).toBeFalsy();
    const theirs = settleConflict(work, "seg-31", "theirs");
    expect(theirs.sets[0].segments.find((s) => s.key === "seg-31")!.removed).toBe(true);
    expect(changesOf(base, theirs).find((c) => c.key === "seg-31")!.kind).toBe("removed");
  });

  it("keeps the draft's new rows and gives the copied ones the next keys", () => {
    const base = draftOfData(before);
    const mine = { ...base, seq: 4 };
    const { work } = copied(base, mine);
    expect(work.sets[0].segments[1].key).toBe("seg-new5");
    expect(work.seq).toBe(5);
  });
});

describe("a proposal the draft cannot take (HSA-395)", () => {
  it("is refused, with the reason, when it writes a record the show draft does not hold", () => {
    const result = copyProposal(draftOfData(before), draftOfData(before), before, after, [...records, { op: "create", type: "Work", id: 901, label: 'Work "Swift"', parent: {} }]);
    expect(result).toEqual({ ok: false, reasons: ['It adds Work "Swift", which the show draft does not hold.'] });
  });

  it("is refused when it moves a row to another set", () => {
    const two = (segmentsOf: (set: number) => EditSegment[]): ShowEditData => ({
      ...before,
      sets: [20, 21].map((id) => ({ ...before.sets[0], id, position: id - 19, segments: segmentsOf(id) })),
    });
    const result = copyProposal(draftOfData(two((id) => (id === 20 ? [lark, plover] : []))), draftOfData(two((id) => (id === 20 ? [lark, plover] : []))), two((id) => (id === 20 ? [lark, plover] : [])), two((id) => (id === 20 ? [lark] : [plover])), [
      { op: "update", type: "Segment", id: 31, label: "Plover", parent: { setId: 21 } },
    ]);
    expect(result).toEqual({ ok: false, reasons: ["It moves a record to another set or row. Copy does not follow a move."] });
  });
});

describe("a proposal that reorders or changes a removed row (HSA-395)", () => {
  const third = editSegment({ id: 32, sortKey: "c", workId: 7, workTitle: "Curlew" });
  const three = (order: EditSegment[]) => show({ segments: order });
  const was = three([lark, plover, third]);
  const now = three([lark, plover, third]);
  // The agent puts Plover first: its sort key falls before Lark's.
  const swapped = three([{ ...plover, sortKey: "0", rev: 2 }, lark, third]);
  const move: ProposedRecord[] = [{ op: "update", type: "Segment", id: 31, label: "Plover", parent: { setId: 20, sortKey: "0" } }];
  const order = (doc: DraftDoc) => doc.sets[0].segments.map((s) => s.key);

  it("takes the agent's order when the draft kept the stored one", () => {
    const base = draftOfData(was);
    const result = copyProposal(base, base, now, swapped, move);
    if (!result.ok) throw new Error(result.reasons.join(" "));
    expect(order(result.work)).toEqual(["seg-31", "seg-30", "seg-32"]);
    expect(result.work.conflicts).toBeUndefined();
  });

  it("keeps the draft's order as a conflict when both put the rows in another order; taking the agent's reorders", () => {
    const base = draftOfData(was);
    const mine: DraftDoc = { ...base, sets: [{ ...base.sets[0], segments: ["seg-32", "seg-30", "seg-31"].map((key) => base.sets[0].segments.find((s) => s.key === key)!) }] };
    const result = copyProposal(base, mine, now, swapped, move);
    if (!result.ok) throw new Error(result.reasons.join(" "));
    expect(order(result.work)).toEqual(["seg-32", "seg-30", "seg-31"]);
    expect(result.work.conflicts).toEqual([{ key: "seg-31", theirs: [{ path: ["order"], value: ["seg-31", "seg-30", "seg-32"] }] }]);
    // The proposal's move waits: no row carries its mark yet.
    expect(result.work.sets[0].segments.some((s) => s.moved)).toBe(false);

    const kept = settleConflict(result.work, "seg-31", "mine");
    expect(order(kept)).toEqual(["seg-32", "seg-30", "seg-31"]);
    expect(kept.conflicts).toBeUndefined();
    const theirs = settleConflict(result.work, "seg-31", "theirs");
    expect(order(theirs)).toEqual(["seg-31", "seg-30", "seg-32"]);
    expect(theirs.conflicts).toBeUndefined();
    expect(theirs.sets[0].segments.find((s) => s.key === "seg-31")!.moved).toBe(true);
  });

  it("raises the order conflict, not a refusal, when the agent's sort key change is on another row than the conflict's key", () => {
    const base = draftOfData(was);
    // The draft moves Curlew to the top. The agent moves Lark after Plover: the first row that differs is Plover.
    const mine: DraftDoc = {
      ...base,
      sets: [{ ...base.sets[0], segments: ["seg-32", "seg-30", "seg-31"].map((key) => ({ ...base.sets[0].segments.find((s) => s.key === key)!, ...(key === "seg-32" ? { moved: true } : {}) })) }],
    };
    const agent = three([{ ...lark, sortKey: "bm", rev: 2 }, plover, third].sort((a, b) => a.sortKey.localeCompare(b.sortKey)));
    const result = copyProposal(base, mine, now, agent, [{ op: "update", type: "Segment", id: 30, label: "Lark", parent: { setId: 20, sortKey: "bm" } }], [{ op: "update", type: "Segment", id: 30, fields: ["sortKey"] }]);
    if (!result.ok) throw new Error(result.reasons.join(" "));
    expect(result.work.conflicts).toEqual([{ key: "seg-31", theirs: [{ path: ["order"], value: ["seg-31", "seg-30", "seg-32"] }] }]);
    expect(order(result.work)).toEqual(["seg-32", "seg-30", "seg-31"]);
  });

  it("keeps a row the draft removed as a conflict when the proposal changes it; taking the agent's brings it back with the agent's values", () => {
    const base = draftOfData(was);
    const mine: DraftDoc = { ...base, sets: [{ ...base.sets[0], segments: base.sets[0].segments.map((s) => (s.key === "seg-31" ? { ...s, removed: true } : s)) }] };
    const noted = three([lark, { ...plover, rev: 2, summary: "Sung twice" }, third]);
    const result = copyProposal(base, mine, now, noted, [{ op: "update", type: "Segment", id: 31, label: "Plover", parent: { setId: 20 } }]);
    if (!result.ok) throw new Error(result.reasons.join(" "));
    const row = (doc: DraftDoc) => doc.sets[0].segments.find((s) => s.key === "seg-31")!;
    expect(row(result.work).removed).toBe(true);
    expect(result.work.conflicts?.map((c) => c.key)).toEqual(["seg-31"]);
    expect(result.work.conflicts?.[0].theirs.map((t) => t.path[0])).toEqual(expect.arrayContaining(["removed"]));

    expect(row(settleConflict(result.work, "seg-31", "mine")).removed).toBe(true);
    const theirs = row(settleConflict(result.work, "seg-31", "theirs"));
    expect(theirs.removed).toBe(false);
    expect(JSON.stringify(theirs)).toContain("Sung twice");
  });

  it("leaves a removed row removed, with no conflict, when the proposal does not change it", () => {
    const base = draftOfData(was);
    const mine: DraftDoc = { ...base, sets: [{ ...base.sets[0], segments: base.sets[0].segments.map((s) => (s.key === "seg-30" ? { ...s, removed: true } : s)) }] };
    const result = copyProposal(base, mine, now, after3(), records);
    if (!result.ok) throw new Error(result.reasons.join(" "));
    expect(result.work.sets[0].segments.find((s) => s.key === "seg-30")!.removed).toBe(true);
    expect(result.work.conflicts).toBeUndefined();
  });

  function after3(): ShowEditData {
    return show({ eventName: "Invented Fest", rev: 2, segments: [lark, editSegment({ id: 900, sortKey: "am", workId: 6, workTitle: "Swift" })] });
  }
});

describe("a proposal that writes a field the draft does not edit (HSA-395)", () => {
  const eventName = { op: "update" as const, type: "Show", id: 1, fields: ["eventName"] };
  const newRow = { op: "create" as const, type: "Segment", id: null, fields: ["setId", "sortKey", "workId"] };

  it("is taken when the merged draft's edits hold each written field", () => {
    const base = draftOfData(before);
    const result = copyProposal(base, base, before, after, records, [eventName, newRow]);
    expect(result.ok).toBe(true);
  });

  it("is refused, naming the field, when a written field would be lost", () => {
    const base = draftOfData(before);
    const result = copyProposal(base, base, before, after, records, [{ ...eventName, fields: ["eventName", "mysteryColumn"] }, newRow]);
    expect(result).toEqual({ ok: false, reasons: ['It writes the Show field "mysteryColumn", which the show draft does not edit.'] });
  });

  it("is refused when a new row's written field is not in the draft's create", () => {
    const base = draftOfData(before);
    const result = copyProposal(base, base, before, after, records, [eventName, { ...newRow, fields: [...newRow.fields, "mysteryColumn"] }]);
    expect(result).toEqual({ ok: false, reasons: ['It writes the Segment field "mysteryColumn", which the show draft does not edit.'] });
  });

  it("does not look for the field of a record in conflict, where the draft keeps its own value", () => {
    const base = draftOfData(before);
    const result = copyProposal(base, patchShow(base, { eventName: "My own name" }), before, after, records, [eventName, newRow]);
    expect(result.ok).toBe(true);
  });
});

describe("new records that point at each other (HSA-395)", () => {
  const verse = { id: 7, label: "Verse 1" };

  it("gives a new rendition the new key of the new entry it names", () => {
    const entry = { id: 910, rev: 1, position: 1, passage: verse, notHeard: false, pageText: "", publicMark: true };
    const rendition = { id: 911, rev: 1, description: "sings heart for flame", passage: null, portionEntryId: 910, change: "CHANGED", wording: "", firstKnownFrom: null, origin: null, originCertainty: "CONFIRMED", pageText: "", publicMark: true };
    const withLyrics = show({ segments: [{ ...lark, portion: [entry], renditions: [rendition] }, plover] });
    const base = draftOfData(before);
    const result = copyProposal(base, base, before, withLyrics, [
      { op: "create", type: "PortionEntry", id: 910, label: "Verse 1", parent: { segmentId: 30 } },
      { op: "create", type: "Rendition", id: 911, label: "sings heart for flame", parent: { segmentId: 30 } },
    ]);
    if (!result.ok) throw new Error(result.reasons.join(" "));
    const lyrics = result.work.sets[0].segments[0].lyrics!;
    expect(lyrics.portion).toEqual([expect.objectContaining({ key: "pe-new1", id: null, rev: 0 })]);
    expect(lyrics.renditions).toEqual([expect.objectContaining({ key: "rd-new2", id: null, rev: 0, entryKey: "pe-new1" })]);
    // The saved edits make the entry first and let the rendition point at it.
    const edits = changesOf(base, result.work).flatMap((c) => c.edits);
    const entryEdit = edits.find((e) => e.type === "PortionEntry")!;
    const renditionEdit = edits.find((e) => e.type === "Rendition")!;
    expect(edits.indexOf(entryEdit)).toBeLessThan(edits.indexOf(renditionEdit));
    expect(renditionEdit.fields?.portionEntryId).toEqual({ ref: entryEdit.ref });
  });

  it("gives new rows in a new set the new set and its own new keys", () => {
    const swift = editSegment({ id: 951, sortKey: "a", workId: 6, workTitle: "Swift" });
    const added = { ...before.sets[0], id: 950, rev: 1, position: 2, segments: [swift] };
    const base = draftOfData(before);
    const result = copyProposal(base, base, before, { ...before, sets: [...before.sets, added] }, [
      { op: "create", type: "Set", id: 950, label: "Set 2", parent: { showId: 1 } },
      { op: "create", type: "Segment", id: 951, label: "Swift", parent: { setId: 950, sortKey: "a" } },
    ]);
    if (!result.ok) throw new Error(result.reasons.join(" "));
    expect(result.work.sets.map((s) => [s.key, s.id])).toEqual([["set-20", 20], ["set-new2", null]]);
    expect(result.work.sets[1].segments).toEqual([expect.objectContaining({ key: "seg-new1", id: null, workLabel: "Swift" })]);
    const edits = changesOf(base, result.work).flatMap((c) => c.edits);
    const setEdit = edits.find((e) => e.type === "Set" && e.op === "create")!;
    const rowEdit = edits.find((e) => e.type === "Segment" && e.op === "create")!;
    expect(edits.indexOf(setEdit)).toBeLessThan(edits.indexOf(rowEdit));
    expect(rowEdit.fields?.setId).toEqual({ ref: setEdit.ref });
  });
});
