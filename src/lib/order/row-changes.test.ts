import { describe, expect, it } from "vitest";
import { moveKept } from "./move-item";
import type { Change, Edit } from "@/lib/changes/draft-change";
import { countedChanges, countedEdits, movedInDraft, movedRows, rowChanges, valueChanges } from "./row-changes";

const row = (key: string, name: string, position: number, removed = false) => ({ key, name, position, removed });
const saved = [row("a", "Alpha", 1), row("b", "Beta", 2), row("c", "Gamma", 3)];

describe("rowChanges", () => {
  it("finds nothing in an unchanged list", () => {
    expect(rowChanges(saved, saved).size).toBe(0);
  });

  it("marks one row for one ↑: the row that went up, not the neighbour it passed", () => {
    const draft = moveKept(saved, 1, 0);
    expect([...rowChanges(saved, draft)]).toEqual([["b", "moved"]]);
  });

  it("marks the row the user moved in a swap: ↓ on the first row marks that row", () => {
    const draft = moveKept(saved, 0, 1);
    expect([...rowChanges(saved, draft, new Set(["a"]))]).toEqual([["a", "moved"]]);
  });

  it("marks one row for a drag of the last row to the top", () => {
    const draft = moveKept(saved, 2, 0);
    expect([...rowChanges(saved, draft)]).toEqual([["c", "moved"]]);
  });

  it("clears the mark when the row goes back to its saved place", () => {
    expect(rowChanges(saved, moveKept(moveKept(saved, 2, 0), 0, 2)).size).toBe(0);
  });

  it("prefers a row the draft marks as moved (the setlist's own mark)", () => {
    const draft = [saved[1], { ...saved[0], moved: true }, saved[2]];
    expect([...movedRows(saved, draft)]).toEqual(["a"]);
  });

  it("leaves out the stored position, so a renumbered list in the same order is unchanged", () => {
    const draft = saved.map((r, i) => ({ ...r, position: 10 + i }));
    expect(rowChanges(saved, draft).size).toBe(0);
  });

  it("marks a new row as new and an edited row as changed, even when it also moved", () => {
    const draft = [{ ...saved[2], name: "Gamma 2" }, saved[0], saved[1], row("d", "Delta", 0)];
    const changes = rowChanges(saved, draft);
    expect(changes.get("c")).toBe("changed");
    expect(changes.get("d")).toBe("new");
    // "a" and "b" only shifted down by one: they keep their order, so they are not marked.
    expect(changes.has("a")).toBe(false);
  });

  it("does not mark the rows after a removed row as moved", () => {
    const draft = [row("a", "Alpha", 1, true), saved[1], saved[2]];
    expect(rowChanges(saved, draft).size).toBe(0);
  });
});

describe("movedInDraft", () => {
  it("finds the moved row of each list at any depth, by key", () => {
    const set = (key: string, segments: object[]) => ({ key, position: 1, segments });
    const before = { sets: [set("s1", saved), set("s2", saved.map((r) => ({ ...r, key: `2${r.key}` })))] };
    const after = { sets: [set("s1", moveKept(saved, 2, 0)), before.sets[1]] };
    expect([...movedInDraft(before, after).keys()]).toEqual(["c"]);
  });
});

const update = (id: number, fields: Record<string, unknown>): Edit => ({ op: "update", type: "PlaceName", id, rev: 1, fields });

describe("countedEdits", () => {
  it("counts one ↑ as one change, though the save renumbers three rows", () => {
    const draft = { names: moveKept(saved, 2, 1) };
    const edits = [update(1, { position: 1 }), update(3, { position: 2 }), update(2, { position: 3 })];
    expect(countedEdits(edits, { names: saved }, draft)).toBe(1);
  });

  it("counts a moved row that also changed once, by its own edit", () => {
    const draft = { names: [{ ...saved[2], name: "Gamma 2" }, saved[0], saved[1]] };
    const edits = [update(3, { name: "Gamma 2", position: 1 }), update(1, { position: 2 }), update(2, { position: 3 })];
    expect(countedEdits(edits, { names: saved }, draft)).toBe(1);
  });

  it("counts every edit that writes more than a place", () => {
    expect(countedEdits([update(1, { name: "x" }), { op: "create", type: "PlaceName", fields: { position: 4 } }], { names: saved }, { names: saved })).toBe(2);
  });
});

const change = (key: string, edits: Edit[], kind: Change["kind"] = "changed"): Change => ({ key, kind, title: key, lines: [], edits, needs: [] });

describe("countedChanges", () => {
  it("counts and marks the moved row only, with its place-only change", () => {
    const changes = [change("b", [update(2, { sortKey: "000050" })]), change("a", [update(1, { sortKey: "000200" })])];
    const counted = countedChanges(changes, ["b"]);
    expect(counted.count).toBe(1);
    expect([...counted.marks]).toEqual([["b", "changed"]]);
    expect([...counted.onlyMoved]).toEqual(["b"]);
  });

  it("keeps every change that writes more than a place, with its own mark", () => {
    const counted = countedChanges([change("b", [update(2, { sortKey: "x", title: "y" })]), change("n", [], "new")], ["b"]);
    expect(counted.count).toBe(2);
    expect(counted.onlyMoved.size).toBe(0);
  });
});

describe("valueChanges", () => {
  it("marks an edited value as changed and an added value as new", () => {
    const changes = valueChanges(["x", "y"], ["x", "z", "w"], (i) => `k${i}`);
    expect([...changes]).toEqual([
      ["k1", "changed"],
      ["k2", "new"],
    ]);
  });
});
