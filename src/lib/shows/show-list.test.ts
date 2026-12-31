import { describe, expect, it } from "vitest";
import { parsePeriod, periodPath } from "@/lib/shows/period";
import { isPlainList, listHref } from "@/lib/lists/address";
import {
  PLAIN_SHOW_LIST,
  periodRedirect,
  sheetButtonWords,
  shownOfWords,
  SHOWS_LIST,
  todayMonthDay,
} from "@/lib/shows/show-list";
import { parseShowListQuery, yearsDate } from "@/lib/validation/show-list";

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
    expect(isPlainList(SHOWS_LIST, parseShowListQuery({ page: "2" }))).toBe(true);
    expect(isPlainList(SHOWS_LIST, parseShowListQuery({ band: "roadhog" }))).toBe(false);
  });

  it("keeps a range of one year from the Years panel on the list", () => {
    expect(periodRedirect({ ...PLAIN_SHOW_LIST, date: "1978--1978" })).toBeNull();
    expect(periodRedirect({ ...PLAIN_SHOW_LIST, date: "1978" })).toBe("/shows/1978");
  });
});

describe("the pill row's addresses (HSA-593)", () => {
  it("reads the kinds and the switches: no kind ticked by default, recording and setlist off", () => {
    const plain = parseShowListQuery({});
    expect([plain.kind, plain.rec, plain.setlist]).toEqual([[], false, false]);
    expect(isPlainList(SHOWS_LIST, plain)).toBe(true);
    const turned = parseShowListQuery({ kind: ["spoken", "concerts", "spoken"], rec: "1", setlist: "1" });
    expect([turned.kind, turned.rec, turned.setlist]).toEqual([["concerts", "spoken"], true, true]);
    expect(isPlainList(SHOWS_LIST, turned)).toBe(false);
  });

  it("drops an unknown kind, and reads all four kinds ticked as no filter", () => {
    expect(parseShowListQuery({ kind: ["maybe", "interviews"] }).kind).toEqual(["interviews"]);
    expect(parseShowListQuery({ kind: ["concerts", "studio", "interviews", "spoken"] }).kind).toEqual([]);
  });

  it("reads the old kind addresses of HSA-592: Only ticks that kind, Leave out ticks the others", () => {
    const kindOf = (params: Record<string, string | string[]>) => parseShowListQuery(params).kind;
    expect(kindOf({ studio: "only" })).toEqual(["studio"]);
    expect(kindOf({ interviews: "only", spoken: "only" })).toEqual(["interviews", "spoken"]);
    expect(kindOf({ studio: "out" })).toEqual(["concerts", "interviews", "spoken"]);
    // The older switch's "0" is Leave out; each key's last value decides.
    expect(kindOf({ studio: "0", interviews: "out", spoken: "out" })).toEqual(["concerts"]);
    expect(kindOf({ studio: ["0", "only"] })).toEqual(["studio"]);
    expect(kindOf({ spoken: "only", interviews: "out" })).toEqual(["spoken"]);
    expect(kindOf({ studio: "in", interviews: "maybe" })).toEqual([]);
    // A `kind` value wins over the old keys.
    expect(kindOf({ kind: "concerts", studio: "only" })).toEqual(["concerts"]);
  });

  it("writes each kind ticked and each switch on, and nothing for the plain list", () => {
    expect(listHref(SHOWS_LIST, PLAIN_SHOW_LIST)).toBe("/shows");
    expect(listHref(SHOWS_LIST, { ...PLAIN_SHOW_LIST, kind: ["concerts", "interviews"], rec: true })).toBe("/shows?kind=concerts&kind=interviews&rec=1");
    expect(listHref(SHOWS_LIST, { ...PLAIN_SHOW_LIST, kind: ["spoken"], setlist: true })).toBe("/shows?kind=spoken&setlist=1");
  });

  it("turns the Years boxes into a date range, and the whole span into no filter", () => {
    const span = { first: 1961, last: 2014 };
    expect(yearsDate(1976, 1984, span)).toBe("1976--1984");
    expect(yearsDate(1984, 1976, span)).toBe("1976--1984");
    expect(yearsDate(1978, 1978, span)).toBe("1978--1978");
    expect(yearsDate(1976, null, span)).toBe("1976--2014");
    expect(yearsDate(null, 1980, span)).toBe("1961--1980");
    expect(yearsDate(1961, 2014, span)).toBe("");
    expect(yearsDate(null, null, span)).toBe("");
    expect(yearsDate(1976, null)).toBe("1976--1976");
    expect(parseShowListQuery({ from: "1976", to: "1984", date: "1990" }, span).date).toBe("1976--1984");
    expect(parseShowListQuery({ from: "", to: "", date: "1978-05" }, span).date).toBe("1978-05");
    expect(parseShowListQuery({ from: "19", to: "" }, span).date).toBe("");
  });

  it("counts the shows that pass of the shows loaded", () => {
    expect(shownOfWords(213, 792)).toBe("213 of 792 shows");
    expect(shownOfWords(792, 792)).toBe("792 shows");
    expect(shownOfWords(1, 1)).toBe("1 show");
    expect(shownOfWords(0, 1)).toBe("0 of 1 show");
  });

  it("names the phone sheet's button by the shows it leaves (HSA-598)", () => {
    expect(sheetButtonWords(213)).toBe("Show 213 shows");
    expect(sheetButtonWords(1)).toBe("Show 1 show");
    expect(sheetButtonWords(0)).toBe("No show matches");
  });
});
