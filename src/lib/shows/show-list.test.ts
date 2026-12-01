import { describe, expect, it } from "vitest";
import { parseShowListQuery } from "@/lib/validation/show-list";
import { PLAIN_SHOW_LIST, filterWords, isPlainShowList, monthDayWords, parseMonthDay, periodRedirect, showListHref, todayMonthDay } from "./show-list";

describe("parseShowListQuery", () => {
  it("reads every filter, keeps several bands and drops bad values", () => {
    const query = parseShowListQuery({ band: ["comfort", "sat-in", "Bad Value!", "comfort"], date: "1978", place: " Fillmore ", page: "x", all: "1" });
    expect(query).toEqual({ ...PLAIN_SHOW_LIST, band: ["comfort", "sat-in"], date: "1978", place: "Fillmore", all: true });
    expect(parseShowListQuery({ on: "5-13", date: "1978/05" })).toEqual(PLAIN_SHOW_LIST);
  });
});

describe("showListHref", () => {
  it("keeps only the filters that are set, with one band parameter per chip", () => {
    expect(showListHref(PLAIN_SHOW_LIST)).toBe("/shows");
    expect(showListHref({ ...PLAIN_SHOW_LIST, band: ["a", "b"], song: "Dire Wolf", page: 2 })).toBe("/shows?band=a&band=b&song=Dire+Wolf&page=2");
    expect(showListHref({ ...PLAIN_SHOW_LIST, all: true, on: "05-13" })).toBe("/shows?on=05-13&all=1");
  });

  it("goes round through the parser", () => {
    const query = { ...PLAIN_SHOW_LIST, band: ["sat-in"], date: "1978--1980", who: "Jane", page: 3 };
    const params = new URLSearchParams(showListHref(query).split("?")[1]);
    const record: Record<string, string[]> = {};
    for (const key of new Set(params.keys())) record[key] = params.getAll(key);
    expect(parseShowListQuery(record)).toEqual(query);
  });
});

describe("periodRedirect", () => {
  it("sends a typed year, month, date or range with no other filter to its page (A2.3)", () => {
    expect(periodRedirect({ ...PLAIN_SHOW_LIST, date: "1978" })).toBe("/1978");
    expect(periodRedirect({ ...PLAIN_SHOW_LIST, date: "1978-05-13" })).toBe("/1978-05-13");
    expect(periodRedirect({ ...PLAIN_SHOW_LIST, date: "1978--1980" })).toBe("/1978--1980");
  });

  it("keeps the list when another filter is set, or the date cannot be read", () => {
    expect(periodRedirect({ ...PLAIN_SHOW_LIST, date: "1978", song: "Ripple" })).toBeNull();
    expect(periodRedirect({ ...PLAIN_SHOW_LIST, date: "1978", band: ["comfort"] })).toBeNull();
    expect(periodRedirect({ ...PLAIN_SHOW_LIST, date: "1978-13" })).toBeNull();
    expect(periodRedirect(PLAIN_SHOW_LIST)).toBeNull();
  });
});

describe("words", () => {
  it("names the filters", () => {
    expect(filterWords({ ...PLAIN_SHOW_LIST, date: "1978-05", on: "05-13", song: "Deal" })).toEqual(["in May 1978", "on May 13 of any year", "song “Deal”"]);
    expect(isPlainShowList(PLAIN_SHOW_LIST)).toBe(true);
    expect(isPlainShowList({ ...PLAIN_SHOW_LIST, page: 4 })).toBe(true);
    expect(isPlainShowList({ ...PLAIN_SHOW_LIST, all: true })).toBe(false);
  });

  it("reads a month and day, February 29 included", () => {
    expect(parseMonthDay("02-29")).toEqual({ month: 2, day: 29 });
    expect(parseMonthDay("04-31")).toBeNull();
    expect(parseMonthDay("13-01")).toBeNull();
    expect(monthDayWords({ month: 5, day: 13 })).toBe("May 13");
  });

  it("takes today in New York time", () => {
    // 03:00 UTC on May 14 is still May 13 in New York.
    expect(todayMonthDay(new Date("1978-05-14T03:00:00Z"))).toEqual({ month: 5, day: 13 });
  });
});
