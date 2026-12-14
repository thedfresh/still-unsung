import { describe, expect, it } from "vitest";
import { moveKept } from "./move-item";
import { rowChanges, valueChanges } from "./row-changes";

const row = (key: string, name: string, position: number, removed = false) => ({ key, name, position, removed });
const saved = [row("a", "Alpha", 1), row("b", "Beta", 2), row("c", "Gamma", 3)];

describe("rowChanges", () => {
  it("finds nothing in an unchanged list", () => {
    expect(rowChanges(saved, saved).size).toBe(0);
  });

  it("marks both rows of a swap as moved, and not the row that kept its place", () => {
    const draft = moveKept(saved, 1, 0);
    expect([...rowChanges(saved, draft)]).toEqual([
      ["b", "moved"],
      ["a", "moved"],
    ]);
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
    expect(changes.get("a")).toBe("moved");
  });

  it("does not mark the rows after a removed row as moved", () => {
    const draft = [row("a", "Alpha", 1, true), saved[1], saved[2]];
    expect(rowChanges(saved, draft).size).toBe(0);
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
