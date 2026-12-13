import { describe, expect, it } from "vitest";
import { moveEdits } from "./edits";

// HSA-511: a value of a fixed list moves by the ⋯ menu, Alt+↑/↓ or a drag, to an index.

const config = { type: "Instrument" };
const rows = (...positions: number[]) => positions.map((position, i) => ({ id: i + 1, rev: 1, position }));
const moved = (edits: ReturnType<typeof moveEdits>) => edits.map((edit) => `${edit.id}:${edit.fields.position}`);

describe("moveEdits", () => {
  it("swaps the positions of two neighbours: two edits", () => {
    expect(moved(moveEdits(config, rows(1, 2, 3), 1, 1))).toEqual(["2:1", "1:2"]);
    expect(moved(moveEdits(config, rows(1, 2, 3), 3, 1))).toEqual(["3:2", "2:3"]);
  });

  it("moves a value further, as a drag does, and writes only the values that change", () => {
    expect(moved(moveEdits(config, rows(10, 20, 30, 40), 4, 1))).toEqual(["4:20", "2:30", "3:40"]);
  });

  it("renumbers two values that share a position, so the new order holds", () => {
    expect(moved(moveEdits(config, rows(1, 1, 2), 1, 1))).toEqual(["1:2", "3:3"]);
  });

  it("gives no edits when nothing moves", () => {
    expect(moveEdits(config, rows(1, 2), 1, 0)).toEqual([]);
    expect(moveEdits(config, rows(1, 2), 1, -1)).toEqual([]);
    expect(moveEdits(config, rows(1, 2), 9, 0)).toEqual([]);
  });
});
