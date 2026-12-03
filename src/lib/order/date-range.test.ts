import { describe, expect, it } from "vitest";
import { liesWithin, mayOverlap, type PartialDateParts } from "./date-range";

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
