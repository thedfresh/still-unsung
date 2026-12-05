import { describe, expect, it } from "vitest";
import { dateSpanProblem, orderOnDateProblem, partialDateProblem } from "./validity";

const date = (year: number | null, month: number | null = null, day: number | null = null) => ({ year, month, day });
const NONE = date(null);

describe("a date that can be (HSA-344)", () => {
  it("takes a year, a month, a full date, a 29 February in a leap year, and no date", () => {
    for (const ok of [date(1978), date(1978, 2), date(1978, 2, 28), date(1980, 2, 29), NONE]) expect(partialDateProblem(ok)).toBeNull();
  });

  it("refuses a day that does not exist, year 0, a month or day out of range, and a missing part", () => {
    expect(partialDateProblem(date(1978, 2, 30))).toBe("That day does not exist in that month.");
    expect(partialDateProblem(date(1979, 2, 29))).toBe("That day does not exist in that month.");
    expect(partialDateProblem(date(0))).toMatch(/the year as a whole number from 1 to 9999/);
    expect(partialDateProblem(date(1978, 13))).toMatch(/the month as a whole number from 1 to 12/);
    expect(partialDateProblem(date(1978, 1, 0))).toMatch(/the day as a whole number from 1 to 31/);
    expect(partialDateProblem(date(null, 5))).toMatch(/Enter the year too/);
    expect(partialDateProblem(date(1978, null, 5))).toMatch(/Enter the month too/);
  });

  it("says which side of a range is wrong, and takes an end with no start", () => {
    expect(dateSpanProblem(date(1978), NONE)).toBeNull();
    expect(dateSpanProblem(date(1978), date(1979))).toBeNull();
    expect(dateSpanProblem(NONE, date(1979))).toBeNull();
    expect(dateSpanProblem(NONE, date(1979, 2, 30))).toEqual({ side: "end", words: "That day does not exist in that month." });
    expect(dateSpanProblem(date(1978, 2, 30), NONE)).toEqual({ side: "start", words: "That day does not exist in that month." });
    expect(dateSpanProblem(date(1978), date(1978, 4, 31))).toEqual({ side: "end", words: "That day does not exist in that month." });
  });

  it("takes an order on the date from 1, or none", () => {
    for (const ok of [null, 1, 2, 9999]) expect(orderOnDateProblem(ok)).toBeNull();
    for (const bad of [0, -1, 1.5, 10000, NaN]) expect(orderOnDateProblem(bad)).toMatch(/whole number from 1/);
  });
});
