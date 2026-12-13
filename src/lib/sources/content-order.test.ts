import { describe, expect, it } from "vitest";
import { moveContent } from "./content-order";
import type { ContentRow } from "./edit-types";

const row = (key: string, position: string, removed = false): ContentRow => ({ key, id: 1, rev: 1, removed, workId: 1, workLabel: key, versionId: "", versionLabel: "", place: "", position });
const keys = (rows: ContentRow[]) => rows.map((r) => `${r.key}:${r.position}`);

describe("moveContent", () => {
  it("moves a row down and numbers the rows in the new order", () => {
    expect(keys(moveContent([row("a", "1"), row("b", "2"), row("c", "")], "a", "down"))).toEqual(["b:1", "a:2", "c:3"]);
  });

  it("moves a row up, and leaves the first row up and the last row down where they are", () => {
    const rows = [row("a", "1"), row("b", "2")];
    expect(keys(moveContent(rows, "b", "up"))).toEqual(["b:1", "a:2"]);
    expect(moveContent(rows, "a", "up")).toBe(rows);
    expect(moveContent(rows, "b", "down")).toBe(rows);
  });

  it("skips a removed row, which keeps its place and its number", () => {
    expect(keys(moveContent([row("a", "1"), row("x", "2", true), row("b", "3")], "a", "down"))).toEqual(["b:1", "x:2", "a:2"]);
  });
});
