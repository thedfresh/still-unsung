import { describe, expect, it } from "vitest";
import { parseDate } from "./dates";


describe("parseDate", () => {

  it("reads a year and a month", () => {
    expect(parseDate("1978")).toEqual({ year: 1978, month: null, day: null });
    expect(parseDate("1978-05")).toEqual({ year: 1978, month: 5, day: null });
    expect(parseDate("May 1978")).toEqual({ year: 1978, month: 5, day: null });
    expect(parseDate("Sept 1978")).toEqual({ year: 1978, month: 9, day: null });
  });
});
