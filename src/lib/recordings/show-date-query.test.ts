import { describe, expect, it } from "vitest";
import { showDateQuery } from "./show-date-query";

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
