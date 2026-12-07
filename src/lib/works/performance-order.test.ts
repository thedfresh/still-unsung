import { describe, expect, it } from "vitest";
import { nextOrder, orderPerformances, type PerformanceOrder } from "./performance-order";

describe("orderPerformances", () => {
  const band = (name: string) => ({ name });
  // Invented rows in date order. Rows 1 and 4 have no gap (a debut, a fragment).
  const rows = [
    { id: 1, gap: null, band: band("Beta Band") },
    { id: 2, gap: 3, band: null },
    { id: 3, gap: 9, band: band("The Alpha Band") },
    { id: 4, gap: null, band: band("Beta Band") },
    { id: 5, gap: 3, band: band("Gamma Band") },
  ];
  const ids = (order: PerformanceOrder) => orderPerformances(rows, order).map((row) => row.id);

  it("sorts by date, and reverses it", () => {
    expect(ids({ sort: "date", dir: "asc" })).toEqual([1, 2, 3, 4, 5]);
    expect(ids({ sort: "date", dir: "desc" })).toEqual([5, 4, 3, 2, 1]);
  });

  it("sorts by gap both ways, rows with no gap last either way", () => {
    expect(ids({ sort: "gap", dir: "asc" })).toEqual([2, 5, 3, 1, 4]);
    expect(ids({ sort: "gap", dir: "desc" })).toEqual([3, 2, 5, 1, 4]);
  });

  it("sorts by band name with the name sort, rows with no band last either way", () => {
    expect(ids({ sort: "band", dir: "asc" })).toEqual([3, 1, 4, 5, 2]);
    expect(ids({ sort: "band", dir: "desc" })).toEqual([5, 1, 4, 3, 2]);
  });

  it("gives the other way for the same column and the first way for a new one", () => {
    expect(nextOrder({ sort: "date", dir: "asc" }, "date")).toEqual({ sort: "date", dir: "desc" });
    expect(nextOrder({ sort: "date", dir: "desc" }, "date")).toEqual({ sort: "date", dir: "asc" });
    expect(nextOrder({ sort: "date", dir: "desc" }, "gap")).toEqual({ sort: "gap", dir: "asc" });
  });
});
