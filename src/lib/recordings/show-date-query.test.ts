import { describe, expect, it } from "vitest";
import { dateMatchRank, isUndatedQuery, showDateQuery, showIsOnDate } from "./show-date-query";

// HSA-454: the text a recording search reads is the date of a show.

describe("the date of a show, typed", () => {
  it("reads a year, a month and a day", () => {
    expect(showDateQuery("1978")).toEqual({ year: 1978 });
    expect(showDateQuery(" 1978-05 ")).toEqual({ year: 1978, month: 5 });
    expect(showDateQuery("1978-05-23")).toEqual({ year: 1978, month: 5, day: 23 });
    expect(showDateQuery("1978-5-3")).toEqual({ year: 1978, month: 5, day: 3 });
  });

  it("reads nothing else, and no month or day that cannot be", () => {
    for (const text of ["", "Winterland", "78", "1978-13", "1978-00-01", "1978-05-32", "1978-05-23 to 1978-05-25", "12"]) expect(showDateQuery(text)).toBeNull();
  });
});

describe("the shows on a typed date", () => {
  const show = (dateYear: number | null, dateMonth: number | null = null, dateDay: number | null = null, end: [number | null, number | null, number | null] = [null, null, null]) => ({
    dateYear,
    dateMonth,
    dateDay,
    dateEndYear: end[0],
    dateEndMonth: end[1],
    dateEndDay: end[2],
  });

  it("holds a year-only show on every day of the year", () => {
    expect(showIsOnDate(show(1978), { year: 1978 })).toBe(true);
    expect(showIsOnDate(show(1978), { year: 1978, month: 5, day: 23 })).toBe(true);
    expect(showIsOnDate(show(1978), { year: 1979 })).toBe(false);
  });

  it("holds a multi-day show on each of its days, across a month or a year", () => {
    const run = show(1978, 5, 23, [null, 5, 25]);
    for (const day of [23, 24, 25]) expect(showIsOnDate(run, { year: 1978, month: 5, day })).toBe(true);
    expect(showIsOnDate(run, { year: 1978, month: 5, day: 26 })).toBe(false);
    expect(showIsOnDate(run, { year: 1978, month: 5, day: 22 })).toBe(false);
    const over = show(1978, 12, 30, [1979, 1, 2]);
    expect(showIsOnDate(over, { year: 1979, month: 1, day: 1 })).toBe(true);
    expect(showIsOnDate(over, { year: 1979 })).toBe(true);
    expect(showIsOnDate(over, { year: 1980 })).toBe(false);
  });

  it("holds a month-only show on every day of the month, and an exact day only on its day", () => {
    expect(showIsOnDate(show(1978, 5), { year: 1978, month: 5, day: 9 })).toBe(true);
    expect(showIsOnDate(show(1978, 5), { year: 1978, month: 6 })).toBe(false);
    expect(showIsOnDate(show(1978, 5, 23), { year: 1978, month: 5, day: 24 })).toBe(false);
  });

  it("holds a show with no year on no date, and reads the word undated", () => {
    expect(showIsOnDate(show(null), { year: 1978 })).toBe(false);
    expect(isUndatedQuery(" Undated ")).toBe(true);
    expect(isUndatedQuery("1978")).toBe(false);
  });
});

describe("the shows dated as finely as the search", () => {
  it("come before the shows of only a month or a year", () => {
    const day = { year: 1978, month: 5, day: 23 };
    expect(dateMatchRank({ dateMonth: 5, dateDay: 23 }, day)).toBe(0);
    expect(dateMatchRank({ dateMonth: 5, dateDay: null }, day)).toBe(1);
    expect(dateMatchRank({ dateMonth: null, dateDay: null }, day)).toBe(1);
    expect(dateMatchRank({ dateMonth: 5, dateDay: null }, { year: 1978, month: 5 })).toBe(0);
    expect(dateMatchRank({ dateMonth: null, dateDay: null }, { year: 1978 })).toBe(0);
  });
});
