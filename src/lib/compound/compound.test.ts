import { describe, expect, it } from "vitest";
import { MODEL } from "@/lib/content-access";
import { PARTS } from "@/lib/data/compound/parts";
import { isMergeable, mergeRefusal } from "./kinds";
import { orderBySet, planMove, stoppedSegues, type SegmentRow } from "./moves";
import { nextSetTypeId, planBreak } from "./set-break";

const row = (id: number, setId: number, sortKey: string, joinsNext: SegmentRow["joinsNext"] = "STOPS"): SegmentRow => ({ id, setId, sortKey, joinsNext });

describe("the parts table", () => {
  it("names only fields that exist and point at their owner", () => {
    for (const [owner, parts] of Object.entries(PARTS)) {
      expect(MODEL.models[owner], owner).toBeDefined();
      for (const [model, field] of parts) expect(MODEL.models[model]?.fields[field]?.fk, `${model}.${field}`).toBe(owner);
    }
  });
});

describe("planMove", () => {
  const sets = () => orderBySet([row(1, 10, "a", "RUNS_INTO"), row(2, 10, "b"), row(3, 10, "c"), row(4, 20, "a")]);

  it("puts the moved rows between their new neighbours and gives them ordered keys, never touching the others", () => {
    const plan = planMove(sets(), [3, 1], { setId: 20, at: "before", target: 4 });
    expect(plan.order.get(10)).toEqual([2]);
    expect(plan.order.get(20)).toEqual([1, 3, 4]);
    const keys = [plan.placed.get(1)!.sortKey, plan.placed.get(3)!.sortKey];
    // Reading order: 1 before 3, both before "a".
    expect(keys[0] < keys[1]).toBe(true);
    expect(keys[1] < "a").toBe(true);
    expect(plan.placed.has(4)).toBe(false);
  });

  it("refuses a place beside a moved row and a row of another set", () => {
    expect(() => planMove(sets(), [1], { setId: 10, at: "after", target: 1 })).toThrow(/moved/);
    expect(() => planMove(sets(), [1], { setId: 20, at: "after", target: 2 })).toThrow(/not in set/);
    expect(() => planMove(sets(), [9], { setId: 20, at: "end" })).toThrow(/does not exist/);
  });
});

describe("stoppedSegues", () => {
  it("stops a segue whose next segment changed, and leaves the others", () => {
    const rows = [row(1, 10, "a", "RUNS_INTO"), row(2, 10, "b", "RUNS_INTO"), row(3, 10, "c"), row(4, 20, "a", "RUNS_INTO"), row(5, 20, "b")];
    // Row 2 leaves the chain: 1 is followed by 3 now. Row 4 still runs into 5.
    const after = new Map([[10, [1, 3]], [20, [4, 5, 2]]]);
    expect(stoppedSegues(rows, after).sort()).toEqual([1, 2]);
  });

  it("stops a segue that would end a set", () => {
    const rows = [row(1, 10, "a"), row(2, 10, "b", "RUNS_INTO"), row(3, 20, "a")];
    expect(stoppedSegues(rows, new Map([[10, [1, 2]], [20, [3]]]))).toEqual([]);
    expect(stoppedSegues([row(1, 10, "a", "RUNS_INTO"), row(2, 10, "b")], new Map([[10, [1]], [20, [2]]]))).toEqual([1]);
  });
});

describe("planBreak", () => {
  const types = [
    { id: 1, label: "Set" },
    { id: 2, label: "First set" },
    { id: 3, label: "Second set" },
    { id: 4, label: "Third set" },
    { id: 5, label: "Encore" },
  ];

  it("makes the plain Set the first set and the new one the second", () => {
    expect(planBreak(types, [1, 5], 0)).toEqual({ newTypeId: 3, retyped: new Map([[0, 2]]) });
  });

  it("counts the numbered sets after the break up by one, and leaves the encore", () => {
    expect(planBreak(types, [2, 3, 5], 0)).toEqual({ newTypeId: 3, retyped: new Map([[1, 4]]) });
  });

  it("takes the next type in the list for a set with no number", () => {
    expect(nextSetTypeId(types, 4)).toBe(5);
    expect(planBreak(types, [5], 0).newTypeId).toBe(5);
  });
});

describe("merge refusals", () => {
  it("lists the kinds that merge, and never merges Robert Hunter away", () => {
    expect(isMergeable("Person")).toBe(true);
    expect(isMergeable("Segment")).toBe(false);
    expect(mergeRefusal("Person", { id: 1, key: "robert-hunter" }, { id: 2 }, 1, 2)).toContain("Robert Hunter");
    expect(mergeRefusal("Person", { id: 2 }, { id: 1, key: "robert-hunter" }, 2, 1)).toBeNull();
    expect(mergeRefusal("Segment", { id: 1 }, { id: 2 }, 1, 2)).toContain("cannot be merged");
    expect(mergeRefusal("Person", { id: 1 }, { id: 1 }, 1, 1)).toContain("itself");
  });
});
