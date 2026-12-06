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
