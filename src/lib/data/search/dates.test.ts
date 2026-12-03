import { describe, expect, it } from "vitest";
import { parseDate } from "./dates";

const day = { year: 1980, month: 2, day: 4 };

describe("parseDate", () => {
  it.each(["1980-02-04", "1980-2-4", "2/4/80", "2/4/1980", "02-04-1980", "2.4.80", "Feb 4 1980", "Feb. 4, 1980", "February 4, 1980", "4 Feb 1980", "Feb 4th, 1980", "feb 4 1980"])(
    "reads %s as 4 February 1980",
    (text) => {
      expect(parseDate(text)).toEqual(day);
    },
  );

  it("reads a year and a month", () => {
    expect(parseDate("1978")).toEqual({ year: 1978, month: null, day: null });
    expect(parseDate("1978-05")).toEqual({ year: 1978, month: 5, day: null });
    expect(parseDate("May 1978")).toEqual({ year: 1978, month: 5, day: null });
    expect(parseDate("Sept 1978")).toEqual({ year: 1978, month: 9, day: null });
  });

  it("puts a two-digit year in the 1900s from 30 up and the 2000s below", () => {
    expect(parseDate("7/15/78")?.year).toBe(1978);
    expect(parseDate("7/15/05")?.year).toBe(2005);
  });

  it("is not a date when the text is a name or the date is impossible", () => {
    for (const text of ["", "Uncle Charlie's", "Jessie James", "2/30/80", "13/1/80", "Feb 30 1980", "May", "Marching Band 1980", "42", "12345"]) {
      expect(parseDate(text), text).toBeNull();
    }
  });
});
