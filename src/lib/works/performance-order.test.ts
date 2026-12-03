import { describe, expect, it } from "vitest";
import { orderByGap } from "./performance-order";

describe("orderByGap", () => {
  const rows = [
    { id: 1, gap: null },
    { id: 2, gap: 3 },
    { id: 3, gap: 9 },
    { id: 4, gap: null },
    { id: 5, gap: 3 },
  ];

  it("keeps date order for the date sort, and puts the longest gap first for the gap sort, rows with no gap last", () => {
    expect(orderByGap(rows, "date").map((row) => row.id)).toEqual([1, 2, 3, 4, 5]);
    expect(orderByGap(rows, "gap").map((row) => row.id)).toEqual([3, 2, 5, 1, 4]);
  });
});
