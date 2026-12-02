import { describe, expect, it } from "vitest";
import { datePartsOf, endDatePartsOf, endKey, endsBeforeStart, liesWithin, mayOverlap, startKey, type PartialDateParts } from "./date-range";

const d = (year: number | null, month: number | null = null, day: number | null = null): PartialDateParts => ({ year, month, day });
const NONE = d(null);

describe("startKey and endKey", () => {
  it("give the first and last day a partial date may be", () => {
    expect([startKey(d(1978)), endKey(d(1978))]).toEqual([19780000, 19789999]);
    expect([startKey(d(1978, 5)), endKey(d(1978, 5))]).toEqual([19780500, 19780599]);
    expect([startKey(d(1978, 5, 13)), endKey(d(1978, 5, 13))]).toEqual([19780513, 19780513]);
    expect([startKey(NONE), endKey(NONE)]).toEqual([null, null]);
  });
});

describe("liesWithin: the whole known date inside (periods, year pages)", () => {
  it("puts a year-only show in its year, not in a month of it", () => {
    expect(liesWithin(d(1978), d(1978), d(1978))).toBe(true);
    expect(liesWithin(d(1978), d(1978, 5), d(1978, 5))).toBe(false);
    expect(liesWithin(d(1978, 5), d(1978), d(1978))).toBe(true);
  });
  it("includes both ends of a range, each with its span", () => {
    expect(liesWithin(d(1980, 12, 31), d(1978), d(1980))).toBe(true);
    expect(liesWithin(d(1978, 1, 1), d(1978), d(1980))).toBe(true);
    expect(liesWithin(d(1981, 1, 1), d(1978), d(1980))).toBe(false);
    expect(liesWithin(d(1978, 8), d(1978, 5), d(1978, 8))).toBe(true);
  });
  it("puts a show with no year in no range", () => {
    expect(liesWithin(NONE, d(1000), d(2999))).toBe(false);
  });
});

describe("mayOverlap: some of the span inside (band membership)", () => {
  it("lets a member from May 1978 cover a show dated 1978 only", () => {
    expect(mayOverlap(d(1978), d(1978, 5), NONE)).toBe(true);
    expect(liesWithin(d(1978), d(1978, 5), d(2999))).toBe(false);
  });
  it("treats an end with no year as open", () => {
    expect(mayOverlap(d(1990, 1, 1), NONE, d(1985))).toBe(false);
    expect(mayOverlap(d(1970, 1, 1), NONE, d(1985))).toBe(true);
    expect(mayOverlap(d(1970, 1, 1), d(1980), NONE)).toBe(false);
  });
  it("lets a show with no year overlap every range", () => {
    expect(mayOverlap(NONE, d(1980), d(1981))).toBe(true);
  });
});

describe("endsBeforeStart", () => {
  it("is true only when the range ends before it starts", () => {
    expect(endsBeforeStart(d(1980), d(1978))).toBe(true);
    expect(endsBeforeStart(d(1978, 5), d(1978))).toBe(false);
    expect(endsBeforeStart(d(1978), d(1978))).toBe(false);
  });
});

describe("datePartsOf and endDatePartsOf", () => {
  it("read a record's date fields", () => {
    const row = { dateYear: 1978, dateMonth: 5, dateDay: null, dateEndYear: 1979, dateEndMonth: null, dateEndDay: null };
    expect(datePartsOf(row)).toEqual(d(1978, 5));
    expect(endDatePartsOf(row)).toEqual(d(1979));
  });
});
