import { describe, expect, it } from "vitest";
import { decadeRows, pickYear, readTypedDates, yearInstead, yearMark } from "./date-picker";
import { monthPeriod, parsePeriod, yearPeriod, yearsPeriod } from "./period";
import { listFilterHref } from "./link-filters";
import { NO_BROWSER_FILTER } from "./show-filters";

/** The address the picker writes for a typed text: the filter's own address (`listFilterHref`). */
function hrefOfTyped(text: string): string | null {
  const typed = readTypedDates(text);
  return typed ? listFilterHref({ ...NO_BROWSER_FILTER, ...typed }) : null;
}

describe("the Dates picker (HSA-672)", () => {
  it("lists only the years with shows, by decade, earliest first", () => {
    expect(decadeRows([1978, 1961, 1979, 1961, 1980, 2015])).toEqual([
      { label: "1960s", years: [1961] },
      { label: "1970s", years: [1978, 1979] },
      { label: "1980s", years: [1980] },
      { label: "2010s", years: [2015] },
    ]);
    expect(decadeRows([])).toEqual([]);
  });

  it("picks one year, then a second year makes a range; the same year again clears it", () => {
    expect(pickYear(null, 1978)).toEqual(yearPeriod(1978));
    expect(pickYear(yearPeriod(1978), 1975)).toEqual(yearsPeriod(1975, 1978));
    expect(pickYear(yearPeriod(1978), 1980)).toEqual(yearsPeriod(1978, 1980));
    expect(pickYear(yearPeriod(1978), 1978)).toBeNull();
    // A range, a month or a day starts again with the year clicked.
    expect(pickYear(yearsPeriod(1975, 1978), 1980)).toEqual(yearPeriod(1980));
    expect(pickYear(monthPeriod(1978, 5), 1979)).toEqual(yearPeriod(1979));
  });

  it("marks the ends of a span of years, and the years inside it or holding a month", () => {
    const span = yearsPeriod(1976, 1978);
    expect([1975, 1976, 1977, 1978, 1979].map((year) => yearMark(span, year))).toEqual([null, "end", "inside", "end", null]);
    expect(yearMark(monthPeriod(1978, 5), 1978)).toBe("inside");
    expect(yearMark(null, 1978)).toBeNull();
  });

  it("reads a typed year, range, month, day and day of any year", () => {
    expect(readTypedDates("1978")).toEqual({ dates: yearPeriod(1978), on: null });
    expect(readTypedDates(" 1977 to 1979 ")).toEqual({ dates: yearsPeriod(1977, 1979), on: null });
    expect(readTypedDates("1979–1977")).toEqual({ dates: yearsPeriod(1977, 1979), on: null });
    expect(readTypedDates("April 1978")).toEqual({ dates: monthPeriod(1978, 4), on: null });
    expect(readTypedDates("May 8, 1978")).toEqual({ dates: parsePeriod("1978-05-08"), on: null });
    expect(readTypedDates("May 8")).toEqual({ dates: null, on: { month: 5, day: 8 } });
    expect(readTypedDates("8th may")).toEqual({ dates: null, on: { month: 5, day: 8 } });
    expect(readTypedDates("Feb 29")).toEqual({ dates: null, on: { month: 2, day: 29 } });
    expect(readTypedDates("1978-05--1978-08")).toEqual({ dates: parsePeriod("1978-05--1978-08"), on: null });
    for (const text of ["", "Box of Rain", "Feb 30", "May", "1978-13", "123"]) expect(readTypedDates(text), text).toBeNull();
  });

  it("writes the addresses of today for each kind of date", () => {
    expect(hrefOfTyped("1978")).toBe("/shows/1978");
    expect(hrefOfTyped("1977 to 1979")).toBe("/shows/1977-1979");
    expect(hrefOfTyped("April 1978")).toBe("/shows/1978-04");
    expect(hrefOfTyped("May 8, 1978")).toBe("/shows/1978-05-08");
    expect(hrefOfTyped("May 8")).toBe("/shows?on=05-08");
    expect(listFilterHref({ ...NO_BROWSER_FILTER, dates: pickYear(yearPeriod(1977), 1979) })).toBe("/shows/1977-1979");
  });

  it("offers the year of a month or a day, only when that year has a show", () => {
    const instead = (text: string) => yearInstead(readTypedDates(text)!, [1977, 1978]);
    expect(instead("April 1978")).toBe(1978);
    expect(instead("January 1, 1977")).toBe(1977);
    for (const text of ["April 1966", "May 8", "1966 to 1967"]) expect(instead(text), text).toBeNull();
  });
});
