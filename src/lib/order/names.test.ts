import { describe, expect, it } from "vitest";
import { compareNamedRecords, sortName } from "./names";

describe("compareNamedRecords", () => {
  it("puts records in the list order: by sort name, then by ID", () => {
    const rows = [
      { id: 3, name: "Cherry" },
      { id: 1, name: "The Banana" },
      { id: 2, name: "Apple" },
      { id: 4, name: "Cherry" },
    ];
    expect([...rows].sort(compareNamedRecords).map((row) => row.id)).toEqual([2, 1, 3, 4]);
  });
});

describe("sortName", () => {
  it("drops a leading The, A or An", () => {
    expect(sortName("The Band")).toBe("band");
    expect(sortName("A Day in the Life")).toBe("day in the life");
    expect(sortName("An Evening")).toBe("evening");
  });
});
