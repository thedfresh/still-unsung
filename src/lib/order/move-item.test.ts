import { describe, expect, it } from "vitest";
import { moveItem, moveKept } from "./move-item";

describe("moveItem: one item of a list to a new index (HSA-394)", () => {
  const list = ["a", "b", "c", "d"];

  it("moves an item down and up", () => {
    expect(moveItem(list, 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(moveItem(list, 3, 1)).toEqual(["a", "d", "b", "c"]);
  });

  it("stops at either end", () => {
    expect(moveItem(list, 1, 9)).toEqual(["a", "c", "d", "b"]);
    expect(moveItem(list, 2, -1)).toEqual(["c", "a", "b", "d"]);
  });

  it("gives back the same list when nothing moves", () => {
    expect(moveItem(list, 2, 2)).toBe(list);
    expect(moveItem(list, 0, -1)).toBe(list);
    expect(moveItem(list, -1, 2)).toBe(list);
    expect(moveItem(list, 4, 0)).toBe(list);
  });
});

describe("moveKept: a row among the rows not removed (HSA-511)", () => {
  const row = (key: string, removed = false) => ({ key, removed });
  const keys = (rows: Array<{ key: string }>) => rows.map((r) => r.key);

  it("moves by the index among the shown rows, and puts a removed row at the end", () => {
    expect(keys(moveKept([row("a"), row("x", true), row("b"), row("c")], 0, 1))).toEqual(["b", "a", "c", "x"]);
    expect(keys(moveKept([row("a"), row("b"), row("c")], 2, 0))).toEqual(["c", "a", "b"]);
  });

  it("gives back the same list when nothing moves", () => {
    const rows = [row("a"), row("b")];
    expect(moveKept(rows, 0, 0)).toBe(rows);
    expect(moveKept(rows, 5, 0)).toBe(rows);
  });
});
