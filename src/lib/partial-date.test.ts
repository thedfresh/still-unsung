import { describe, expect, it } from "vitest";
import { dateTextOf, parseDateText } from "./partial-date";

// The show editor's one date box (S8). Invented dates only.

const span = (text: string) => {
  const result = parseDateText(text);
  if (!result.ok) throw new Error(result.error);
  return result.span;
};
const errorOf = (text: string) => {
  const result = parseDateText(text);
  return result.ok ? null : result.error;
};

describe("parseDateText", () => {
  it("reads a full date, a year and month, and a year only, and never fills a missing part", () => {
    expect(span("1980-02-04")).toEqual({ start: { year: 1980, month: 2, day: 4 }, end: null });
    expect(span(" 1980-2-4 ")).toEqual({ start: { year: 1980, month: 2, day: 4 }, end: null });
    expect(span("1980-02")).toEqual({ start: { year: 1980, month: 2, day: null }, end: null });
    expect(span("1980")).toEqual({ start: { year: 1980, month: null, day: null }, end: null });
  });

  it("reads an empty box as a date that is not known", () => {
    expect(span("")).toEqual({ start: { year: null, month: null, day: null }, end: null });
    expect(span("   ")).toEqual({ start: { year: null, month: null, day: null }, end: null });
  });

  it("reads a range in full, and the short end forms after a full start", () => {
    expect(span("1980-02-04 to 1980-02-06")).toEqual({ start: { year: 1980, month: 2, day: 4 }, end: { year: 1980, month: 2, day: 6 } });
    expect(span("1978-07-20 to 22")).toEqual({ start: { year: 1978, month: 7, day: 20 }, end: { year: 1978, month: 7, day: 22 } });
    expect(span("1978-07-30 TO 08-02")).toEqual({ start: { year: 1978, month: 7, day: 30 }, end: { year: 1978, month: 8, day: 2 } });
    expect(span("1980-11 to 1980-12")).toEqual({ start: { year: 1980, month: 11, day: null }, end: { year: 1980, month: 12, day: null } });
    expect(span("1980-02 to 1980-03-01")).toEqual({ start: { year: 1980, month: 2, day: null }, end: { year: 1980, month: 3, day: 1 } });
    expect(span("1980 to 1981")).toEqual({ start: { year: 1980, month: null, day: null }, end: { year: 1981, month: null, day: null } });
  });

  it("says what is wrong with a date it cannot read", () => {
    expect(errorOf("Feb 4 1980")).toMatch(/Type the date as 1980-02-04/);
    expect(errorOf("80-02-04")).toMatch(/Type the date as/);
    expect(errorOf("1980-13")).toMatch(/month/);
    expect(errorOf("1981-02-29")).toBe("That day does not exist in that month.");
    expect(errorOf("1980-02-06 to 1980-02-04")).toMatch(/^The end of the range must come after its start/);
    expect(errorOf("1980-02-04 to 1980-02-04")).toMatch(/^The end of the range must come after its start/);
    // An end that falls inside the start is no range.
    expect(errorOf("1980 to 1980-06")).toMatch(/^The end of the range must come after its start/);
    expect(errorOf("1980-02 to 1980-02-15")).toMatch(/^The end of the range must come after its start/);
    // A short end cannot cross into the next year: the message says to give it in full.
    expect(errorOf("1980-12-30 to 01-02")).toMatch(/in full when it falls in another year/);
    expect(errorOf("1980-02 to 06")).toMatch(/end of the range in full/);
    expect(errorOf("1980 to 1981 to 1982")).toMatch(/Type the date as/);
  });
});

describe("dateTextOf", () => {
  it("writes a stored date back into the box, and reads back the same", () => {
    for (const text of ["1980-02-04", "1980-02", "1980", "1980-02-04 to 1980-02-06", "1980 to 1981", ""]) {
      expect(dateTextOf(span(text))).toBe(text);
    }
    expect(dateTextOf(span("1978-07-20 to 22"))).toBe("1978-07-20 to 1978-07-22");
  });
});
