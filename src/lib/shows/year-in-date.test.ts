import { describe, expect, it } from "vitest";
import { yearInDate } from "./period";

describe("yearInDate", () => {
  it.each([
    ["May 19, 1990", 1990, "May 19, ", "1990", "", "/shows/1990"],
    ["Summer 1963", 1963, "Summer ", "1963", "", "/shows/1963"],
    ["May 17–19, 1963", 1963, "May 17–19, ", "1963", "", "/shows/1963"],
    ["1976", 1976, "", "1976", "", "/shows/1976"],
    ["1962–1963", 1962, "", "1962–1963", "", "/shows/1962-1963"],
  ])("links the year of %s", (text, year, before, linked, after, href) => {
    expect(yearInDate(text, year)).toEqual({ before, text: linked, after, href });
  });

  it("gives nothing for a date with no year, or a text without it", () => {
    expect(yearInDate("Date not known", null)).toBeNull();
    expect(yearInDate("Date not known", 1963)).toBeNull();
  });
});
