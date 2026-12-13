import { describe, expect, it } from "vitest";
import { addContent, moveContent } from "./content-order";
import type { ContentRow } from "./edit-types";

const row = (key: string, position: string, removed = false): ContentRow => ({ key, id: 1, rev: 1, removed, workId: 1, workLabel: key, versionId: "", versionLabel: "", place: "", position });
const keys = (rows: ContentRow[]) => rows.map((r) => `${r.key}:${r.position}`);

describe("moveContent", () => {
  it("moves a row down and numbers the rows in the new order", () => {
    expect(keys(moveContent([row("a", "1"), row("b", "2"), row("c", "")], 0, 1))).toEqual(["b:1", "a:2", "c:3"]);
  });

  it("moves a row more than one step, as a drag does", () => {
    expect(keys(moveContent([row("a", "1"), row("b", "2"), row("c", "3")], 2, 0))).toEqual(["c:1", "a:2", "b:3"]);
  });

  it("moves a row up, and gives the list back when nothing moves", () => {
    const rows = [row("a", "1"), row("b", "2")];
    expect(keys(moveContent(rows, 1, 0))).toEqual(["b:1", "a:2"]);
    expect(moveContent(rows, 0, -1)).toBe(rows);
    expect(moveContent(rows, 1, 1)).toBe(rows);
  });

  it("skips a removed row, which goes to the end and keeps its number", () => {
    expect(keys(moveContent([row("a", "1"), row("x", "2", true), row("b", "3")], 0, 1))).toEqual(["b:1", "a:2", "x:2"]);
  });
});

describe("addContent", () => {
  it("numbers a new row after every row, a removed one too", () => {
    expect(keys(addContent([], row("n", "")))).toEqual(["n:1"]);
    expect(keys(addContent([row("a", "1"), row("x", "5", true)], row("n", "")))).toEqual(["a:1", "x:5", "n:6"]);
  });

  it("numbers the kept rows 1, 2, 3 first when one has no order, so the new row saves last", () => {
    expect(keys(addContent([row("a", "4"), row("b", ""), row("x", "", true)], row("n", "")))).toEqual(["a:1", "b:2", "x:", "n:3"]);
  });
});
