import { describe, expect, it } from "vitest";
import { nameNeighbours, sortName } from "./names";

describe("nameNeighbours", () => {
  const rows = [
    { id: 3, name: "Cherry" },
    { id: 1, name: "The Banana" },
    { id: 2, name: "Apple" },
    { id: 4, name: "Cherry" },
  ];

  it("gives the records before and after in the list order: by sort name, then by ID", () => {
    expect(nameNeighbours(rows, 1)).toEqual({ previous: { id: 2, name: "Apple" }, next: { id: 3, name: "Cherry" } });
    expect(nameNeighbours(rows, 3).next).toEqual({ id: 4, name: "Cherry" });
  });

  it("gives null at an end, and for a record not in the list", () => {
    expect(nameNeighbours(rows, 2).previous).toBeNull();
    expect(nameNeighbours(rows, 4).next).toBeNull();
    expect(nameNeighbours(rows, 99)).toEqual({ previous: null, next: null });
  });
});

describe("sortName", () => {
  it("drops a leading The, A or An", () => {
    expect(sortName("The Band")).toBe("band");
    expect(sortName("A Day in the Life")).toBe("day in the life");
    expect(sortName("An Evening")).toBe("evening");
  });
});
