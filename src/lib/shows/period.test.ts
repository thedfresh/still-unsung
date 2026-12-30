import { describe, expect, it } from "vitest";
import { isSingle, monthPeriod, parsePeriod, periodPath, periodInSentence, periodText, yearPeriod, yearsPeriod } from "./period";

// The date addresses (HSA-631): every form reads, and each period writes one address.

describe("parsePeriod", () => {
  it("reads a year range with one hyphen and with two", () => {
    expect(parsePeriod("1977-1979")).toEqual(yearsPeriod(1977, 1979));
    expect(parsePeriod("1977--1979")).toEqual(yearsPeriod(1977, 1979));
    expect(parsePeriod("1978-1978")).toEqual(yearPeriod(1978));
  });

  it("still reads a month as a month and a day as a day", () => {
    expect(parsePeriod("1978-05")).toEqual(monthPeriod(1978, 5));
    expect(parsePeriod("1978-12")).toEqual(monthPeriod(1978, 12));
    expect(parsePeriod("1978-05-13")).toMatchObject({ from: { year: 1978, month: 5, day: 13 } });
    expect(parsePeriod("1978-05--1978-08")).toMatchObject({ from: { month: 5 }, to: { month: 8 } });
  });

  it("refuses a range that ends before it starts, a bad month and other text", () => {
    for (const text of ["1979-1977", "1978-13", "1978-1", "19777-1979", "1977-1979-1980", "1977--1978--1979", "1977-197"]) expect(parsePeriod(text), text).toBeNull();
  });
});

describe("the address and the title of a period", () => {
  it("writes whole-year ranges with one hyphen, other ranges with two", () => {
    expect(periodText(yearsPeriod(1977, 1979))).toBe("1977-1979");
    expect(periodText(yearsPeriod(1978, 1978))).toBe("1978");
    expect(periodText(parsePeriod("1978-05--1978-08")!)).toBe("1978-05--1978-08");
    expect(periodPath(yearsPeriod(1977, 1979))).toBe("/shows/1977-1979");
    expect(periodPath(monthPeriod(1978, 5))).toBe("/shows/1978-05");
    expect(isSingle(yearsPeriod(1978, 1978))).toBe(true);
  });

  it("names the period inside a sentence", () => {
    expect(periodInSentence(yearPeriod(1978))).toBe("in 1978");
    expect(periodInSentence(monthPeriod(1978, 5))).toBe("in May 1978");
    expect(periodInSentence(yearsPeriod(1977, 1979))).toBe("from 1977 to 1979");
    expect(periodInSentence(parsePeriod("1978-05-13")!)).toBe("on May 13, 1978");
  });
});
