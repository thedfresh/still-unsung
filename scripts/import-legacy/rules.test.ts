import { describe, expect, it } from "vitest";
import {
  isSeasonDate,
  splitMarkedCredit,
  splitTimeOfDay,
} from "./rules.ts";

describe("splitMarkedCredit (review list 08)", () => {
  it("credits a name marked with ? as possible", () => {
    expect(splitMarkedCredit("Test Author?, Other Writer")).toEqual([{ name: "Test Author", possible: true }, { name: "Other Writer", possible: false }]);
    expect(splitMarkedCredit("Test Author(?)")).toEqual([{ name: "Test Author", possible: true }]);
    expect(splitMarkedCredit("Test Author")).toEqual([{ name: "Test Author", possible: false }]);
    expect(splitMarkedCredit("Traditional?")).toBeNull();
  });
});

describe("audit decisions (items 118 to 121)", () => {

  it("reads season dates and a time of day in the written date", () => {
    expect(isSeasonDate("Summer 1976")).toBe(true);
    expect(isSeasonDate("June 1976")).toBe(false);
    expect(splitTimeOfDay("June 5, 1977 (Afternoon)")).toEqual({ display: "June 5, 1977", label: "Afternoon" });
    expect(splitTimeOfDay("June 5, 1977")).toEqual({ display: "June 5, 1977", label: null });
    expect(splitTimeOfDay(null)).toEqual({ display: null, label: null });
  });
});
