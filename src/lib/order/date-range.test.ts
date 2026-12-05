import { describe, expect, it } from "vitest";
import { endFollowsStart, liesWithin, mayOverlap, type PartialDateParts } from "./date-range";

const d = (year: number | null, month: number | null = null, day: number | null = null): PartialDateParts => ({ year, month, day });
const NONE = d(null);

describe("liesWithin: the whole known date inside (periods, year pages)", () => {
  it("puts a year-only show in its year, not in a month of it", () => {
    expect(liesWithin(d(1978), d(1978), d(1978))).toBe(true);
    expect(liesWithin(d(1978), d(1978, 5), d(1978, 5))).toBe(false);
    expect(liesWithin(d(1978, 5), d(1978), d(1978))).toBe(true);
  });
});

describe("mayOverlap: some of the span inside (band membership)", () => {
  it("lets a member from May 1978 cover a show dated 1978 only", () => {
    expect(mayOverlap(d(1978), d(1978, 5), NONE)).toBe(true);
    expect(liesWithin(d(1978), d(1978, 5), d(2999))).toBe(false);
  });
});

describe("endFollowsStart: a record's own date range (save rule 25)", () => {
  it("takes an end that starts after the whole start is over", () => {
    expect(endFollowsStart(d(1980, 2, 4), d(1980, 2, 6))).toBe(true);
    expect(endFollowsStart(d(1980), d(1981))).toBe(true);
    expect(endFollowsStart(d(1980, 2), d(1980, 3))).toBe(true);
  });

  it("refuses an end before the start, a one-day range, and an end inside the start", () => {
    expect(endFollowsStart(d(1980, 2, 6), d(1980, 2, 4))).toBe(false);
    expect(endFollowsStart(d(1980, 2, 4), d(1980, 2, 4))).toBe(false);
    expect(endFollowsStart(d(1980), d(1980, 6))).toBe(false);
    expect(endFollowsStart(d(1980, 2), d(1980, 2, 15))).toBe(false);
  });

  it("takes a start and end in the same month, or the same year, with no day (HSA-343)", () => {
    expect(endFollowsStart(d(1977, 5), d(1977, 5))).toBe(true);
    expect(endFollowsStart(d(1977), d(1977))).toBe(true);
    expect(endFollowsStart(d(1977, 5, 1), d(1977, 5))).toBe(false);
    expect(endFollowsStart(d(1977), d(1977, 5))).toBe(false);
  });

  it("asks nothing of a side with no year: an end with no year is no end", () => {
    expect(endFollowsStart(d(1980, 2, 4), NONE)).toBe(true);
    expect(endFollowsStart(NONE, d(1980))).toBe(true);
  });
});
