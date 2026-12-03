import { describe, expect, it } from "vitest";
import { parsePeriod, periodPath } from "@/lib/shows/period";
import { hasListFilter, PLAIN_SHOW_LIST, periodRedirect, todayMonthDay } from "@/lib/shows/show-list";
import { parseShowListQuery } from "@/lib/validation/show-list";

describe("today on the home page", () => {
  it("is the date in Pacific time, not New York time", () => {
    // 03:30 UTC on 16 July is still 15 July in Pacific time (8:30 pm), and 16 July in New York.
    expect(todayMonthDay(new Date("2026-07-16T03:30:00Z"))).toEqual({ month: 7, day: 15 });
    expect(todayMonthDay(new Date("2026-12-01T09:00:00Z"))).toEqual({ month: 12, day: 1 });
  });
});

describe("the addresses of the show lists", () => {
  it("puts a year, month and day page under /shows", () => {
    expect(periodPath(parsePeriod("1978") as never)).toBe("/shows/1978");
    expect(periodPath(parsePeriod("1978-07") as never)).toBe("/shows/1978-07");
    expect(periodPath(parsePeriod("1978-07-15") as never)).toBe("/shows/1978-07-15");
  });

  it("sends a typed single date to its page and keeps a range on the filtered list", () => {
    expect(periodRedirect({ ...PLAIN_SHOW_LIST, date: "1978-07" })).toBe("/shows/1978-07");
    expect(periodRedirect({ ...PLAIN_SHOW_LIST, date: "1978--1980" })).toBeNull();
    expect(periodRedirect({ ...PLAIN_SHOW_LIST, date: "1978", place: "Fillmore" })).toBeNull();
  });

  it("reads the band filter as the six groups and drops any other value", () => {
    expect(parseShowListQuery({ band: ["dinosaurs", "ad-hoc", "garcia-band", "sat-in"] }).band).toEqual(["dinosaurs", "ad-hoc"]);
    // The index is the plain list or a band choice; any other filter makes `/shows` the filtered list.
    expect(hasListFilter(parseShowListQuery({ band: "roadhog", page: "2" }))).toBe(false);
    expect(hasListFilter(parseShowListQuery({ song: "Box" }))).toBe(true);
  });
});
