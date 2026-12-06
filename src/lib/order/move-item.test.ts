import { describe, expect, it } from "vitest";
import { moveItem } from "./move-item";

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
