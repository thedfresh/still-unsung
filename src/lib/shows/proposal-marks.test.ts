import { describe, expect, it } from "vitest";
import type { ProposedRecord } from "@/lib/data/changes/pending";
import { draftOfData } from "./draft";
import { proposalMarks } from "./proposal-marks";
import { editSegment, editShowData } from "./test-objects";

// HSA-232: where an agent's proposal shows in the show editor. Invented data only.

const doc = draftOfData(
  editShowData({
    status: "TOOK_PLACE",
    bill: [{ id: 40, rev: 1, position: 1, role: "OPENER", certainty: "CONFIRMED", actName: "Invented Act", actHref: null, actBandId: 41, actPersonId: null, pageText: "", publicMark: true }],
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
        segments: [editSegment({ id: 30, sortKey: "b" }), editSegment({ id: 31, sortKey: "d", number: "2" })],
      },
    ],
  }),
);

const record = (over: Partial<ProposedRecord> & Pick<ProposedRecord, "op" | "type" | "id">): ProposedRecord => ({ label: `${over.type} ${over.id}`, parent: {}, ...over });

describe("the marks of an agent's proposal in the show editor", () => {
  it("marks the line of each stored record the proposal changes or removes, by its kind", () => {
    const { marks } = proposalMarks(doc, [
      record({ op: "update", type: "Show", id: 1 }),
      record({ op: "delete", type: "Segment", id: 31, parent: { setId: 20 } }),
      record({ op: "update", type: "BillEntry", id: 40, parent: { showId: 1 } }),
    ]);
    expect(Object.fromEntries(marks)).toEqual({ show: "changed", "seg-31": "removed", "bill-40": "changed" });
  });

  it("marks the line a record hangs from as changed, never over its own stronger mark", () => {
    const { marks } = proposalMarks(doc, [
      record({ op: "create", type: "Citation", id: 900, parent: { entityId: 30 } }),
      record({ op: "create", type: "Reference", id: 901, parent: { fromId: 20 } }),
      record({ op: "delete", type: "Segment", id: 31, parent: { setId: 20 } }),
      record({ op: "create", type: "PortionEntry", id: 902, parent: { segmentId: 31 } }),
      record({ op: "create", type: "LineupEntry", id: 903, parent: { showId: 1 } }),
    ]);
    expect(Object.fromEntries(marks)).toEqual({ "seg-30": "changed", "set-20": "changed", "seg-31": "removed", show: "changed" });
  });

  it("shows a new row in its set, at its place by sort key, and marks the set", () => {
    const { marks, rows } = proposalMarks(doc, [
      record({ op: "create", type: "Segment", id: 905, label: 'Segment "Late Song"', parent: { setId: 20, sortKey: "e" } }),
      record({ op: "create", type: "Segment", id: 904, label: 'Segment "Early Song"', parent: { setId: 20, sortKey: "c" } }),
    ]);
    expect(marks.get("set-20")).toBe("changed");
    expect(rows.get("set-20")?.map((row) => [row.label, row.sortKey])).toEqual([
      ['Segment "Early Song"', "c"],
      ['Segment "Late Song"', "e"],
    ]);
  });

  it("marks nothing for a record of another show", () => {
    const { marks, rows } = proposalMarks(doc, [
      record({ op: "update", type: "Show", id: 2 }),
      record({ op: "create", type: "Segment", id: 906, parent: { setId: 77, sortKey: "a" } }),
    ]);
    expect(marks.size).toBe(0);
    expect(rows.size).toBe(0);
  });
});
