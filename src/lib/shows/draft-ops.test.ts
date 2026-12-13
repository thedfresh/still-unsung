import { describe, expect, it } from "vitest";
import { moveShown } from "./draft-ops";

// HSA-512: the bill and the sets move by shown index (a drag, Alt ↑ and Alt ↓, Move up and Move
// down). A removed item is not shown, so it keeps its place. Invented data only.

const row = (key: string, removed = false) => ({ key, removed });
const keys = (list: Array<{ key: string }>) => list.map((item) => item.key);
const hidden = (item: { removed: boolean }) => item.removed;

describe("moveShown", () => {
  it("moves an item down one shown place, past a removed item that keeps its place", () => {
    const list = [row("a"), row("x", true), row("b"), row("c")];
    expect(keys(moveShown(list, 0, 1, hidden))).toEqual(["b", "x", "a", "c"]);
  });

  it("moves an item from the end to the start", () => {
    const list = [row("a"), row("b"), row("c")];
    expect(keys(moveShown(list, 2, 0, hidden))).toEqual(["c", "a", "b"]);
  });

  it("gives back the list itself when nothing moves", () => {
    const list = [row("a"), row("b")];
    expect(moveShown(list, 1, 1, hidden)).toBe(list);
    expect(moveShown(list, 5, 0, hidden)).toBe(list);
  });
});
