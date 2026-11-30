import { describe, expect, it } from "vitest";
import { duplicateFixKeys } from "./fix-source.ts";

// Invented entries only: the real reviewed list is private.
describe("duplicateFixKeys (keys listed twice in the reviewed list)", () => {
  it("finds a key repeated in one map, and in a nested map, but not across maps", () => {
    const source = `
export const SEGMENT_FIXES = new Map([
  [1, { delivery: "PLAYED" }],
  [2, { delivery: "PLAYED" }],
  [1, { noteIsPortion: true }],
]);
export const REVIEWED_ROWS = new Map([
  ["01-list", new Map([["events:1", "a"], ["events:1", "b"]])],
  ["02-list", new Map([["events:1", "c"]])],
  ["01-list", new Map([["events:2", "d"]])],
]);
export const SET_NOTES = new Map([[2, "x"]]);
`;
    expect(duplicateFixKeys(source)).toEqual([
      "SEGMENT_FIXES: key 1 on line 5 repeats line 3; the earlier entry is lost",
      'REVIEWED_ROWS: key "01-list" on line 10 repeats line 8; the earlier entry is lost',
      'REVIEWED_ROWS: key "events:1" on line 8 repeats line 8; the earlier entry is lost',
    ]);
  });

  it("finds nothing in a list with no repeats", () => {
    expect(duplicateFixKeys(`export const BILLED_AS = new Map([[1, "a"], [2, "b"]]);`)).toEqual([]);
  });
});
