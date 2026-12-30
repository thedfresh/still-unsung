import { describe, expect, it } from "vitest";
import { PLAIN_SHOW_LIST } from "./show-list";
import { browserFilterOf, datesInSentence, kindCounts, linkChips, listFilterHref, listFilterOf, listHeadingName, listTitle, NO_BROWSER_FILTER, packFlags, periodOfPath, pillWords, sameFilter, serverQueryOf, shownIds, unpackFlags, withBrowserFilter, yearCounts, yearsWithShows, type BrowserFilter, type ShowFlags } from "./show-filters";
import { monthPeriod, parsePeriod, periodSteps, yearPeriod, yearsPeriod } from "./period";
import { parseShowListQuery } from "@/lib/validation/show-list";

/** Five invented shows: two concerts, an interview, a reading, a studio session of readings. Dates full, partial and unknown. */
const FLAGS: ShowFlags[] = [
  { id: 1, year: 1978, month: 5, day: 13, group: "robert-hunter", kind: "other", spoken: false, rec: true, setlist: true },
  { id: 2, year: 1978, month: null, day: null, group: "comfort", kind: "other", spoken: false, rec: false, setlist: false },
  { id: 3, year: 1980, month: 2, day: null, group: "robert-hunter", kind: "interview", spoken: false, rec: false, setlist: false },
  { id: 4, year: 1982, month: 7, day: 4, group: "robert-hunter", kind: "other", spoken: true, rec: false, setlist: true },
  { id: 5, year: null, month: null, day: null, group: "ad-hoc", kind: "studio", spoken: true, rec: true, setlist: true },
];

/** A filter with only this date span: "1978", "1978-05", "1977-1979". */
const dated = (text: string): BrowserFilter => ({ ...NO_BROWSER_FILTER, dates: parsePeriod(text) });

describe("the pill row's filters (HSA-593)", () => {
  it("lists every show with no filter, and the shows that pass with one", () => {
    expect([...shownIds(FLAGS, NO_BROWSER_FILTER)]).toEqual([1, 2, 3, 4, 5]);
    expect([...shownIds(FLAGS, { ...NO_BROWSER_FILTER, kinds: ["spoken"] })]).toEqual([4, 5]);
    expect([...shownIds(FLAGS, { ...NO_BROWSER_FILTER, kinds: ["concerts"], rec: true })]).toEqual([1]);
    expect([...shownIds(FLAGS, { ...NO_BROWSER_FILTER, dates: yearsPeriod(1978, 1980), bands: ["robert-hunter"] })]).toEqual([1, 3]);
  });

  it("filters by a month, a day and a range by the partial-date rule: a show dated only 1978 is not in May 1978 (HSA-631)", () => {
    expect([...shownIds(FLAGS, dated("1978"))]).toEqual([1, 2]);
    expect([...shownIds(FLAGS, dated("1978-05"))]).toEqual([1]);
    expect([...shownIds(FLAGS, dated("1978-05-13"))]).toEqual([1]);
    expect([...shownIds(FLAGS, dated("1978-05-14"))]).toEqual([]);
    expect([...shownIds(FLAGS, dated("1977-1980"))]).toEqual([1, 2, 3]);
    expect([...shownIds(FLAGS, dated("1978-05--1980-02"))]).toEqual([1, 3]);
    expect([...shownIds(FLAGS, dated("1978-06--1980-01"))]).toEqual([]);
  });

  it("counts each kind under every filter but the kinds; a show of two kinds counts under both", () => {
    const counts = kindCounts(FLAGS, { ...NO_BROWSER_FILTER, kinds: ["concerts"], rec: true });
    expect(counts.map((one) => [one.value, one.count, one.chosen])).toEqual([
      ["concerts", 1, true],
      ["studio", 1, false],
      ["interviews", 0, false],
      ["spoken", 1, false],
    ]);
  });

  it("filters by a day of any year, by the server's rule: only a show with that month and day (HSA-672)", () => {
    const may13 = { ...NO_BROWSER_FILTER, on: { month: 5, day: 13 } };
    expect([...shownIds(FLAGS, may13)]).toEqual([1]);
    expect([...shownIds(FLAGS, { ...may13, dates: yearPeriod(1980) })]).toEqual([]);
    expect([...shownIds(FLAGS, { ...NO_BROWSER_FILTER, on: { month: 5, day: 14 } })]).toEqual([]);
    // The years' counts leave out the dates, the day too.
    expect(yearCounts(FLAGS, may13)).toEqual([
      { year: 1978, count: 2 },
      { year: 1980, count: 1 },
      { year: 1982, count: 1 },
    ]);
    expect(yearsWithShows(FLAGS)).toEqual([1978, 1980, 1982]);
  });

  it("names a pill's value when it is in use", () => {
    expect(pillWords(NO_BROWSER_FILTER)).toEqual({ dates: "Dates", bands: "Band", kinds: "Kind of show" });
    expect(pillWords({ ...NO_BROWSER_FILTER, dates: yearsPeriod(1976, 1978), bands: ["comfort"], kinds: ["studio"] })).toEqual({ dates: "1976–1978", bands: "Comfort", kinds: "Studio sessions" });
    expect(pillWords({ ...NO_BROWSER_FILTER, dates: yearPeriod(1978), bands: ["comfort", "roadhog"], kinds: ["concerts", "spoken"] })).toEqual({ dates: "1978", bands: "2 bands", kinds: "2 kinds" });
    expect(pillWords(dated("1978-05")).dates).toBe("May 1978");
    expect(pillWords({ ...NO_BROWSER_FILTER, on: { month: 5, day: 8 } }).dates).toBe("May 8");
    expect(pillWords({ ...NO_BROWSER_FILTER, kinds: ["concerts", "studio", "interviews", "spoken"] }).kinds).toBe("Kind of show");
  });

  it("names the dates in the title and the heading: a period, a day of any year, or both (HSA-672)", () => {
    expect(listTitle({ dates: null, on: null })).toBe("Shows – StillUnsung");
    expect(listTitle({ dates: yearPeriod(1978), on: null })).toBe("Shows in 1978 – StillUnsung");
    expect(listTitle({ dates: null, on: { month: 5, day: 8 } })).toBe("Shows on May 8 – StillUnsung");
    expect(listTitle({ dates: yearsPeriod(1977, 1979), on: { month: 5, day: 8 } })).toBe("Shows on May 8 from 1977 to 1979 – StillUnsung");
    expect(listHeadingName({ ...NO_BROWSER_FILTER, on: { month: 5, day: 8 } })).toBe("May 8");
    expect(listHeadingName(dated("1978-04"))).toBe("April 1978");
    expect(datesInSentence({ dates: monthPeriod(1966, 4), on: null })).toBe("in April 1966");
  });

  it("reads the address into the pills and writes the pills back, keeping a link's filters", () => {
    const query = parseShowListQuery({ date: "1976--1978", band: ["roadhog", "comfort"], kind: "studio", rec: "1", place: "Testville" });
    const filter = browserFilterOf(query);
    expect(filter).toEqual({ dates: yearsPeriod(1976, 1978), on: null, bands: ["roadhog", "comfort"], kinds: ["studio"], rec: true, setlist: false });
    // A day of any year is a pill's filter too (HSA-672): it reads and writes back as `on`.
    const day = browserFilterOf(parseShowListQuery({ on: "05-08", band: "comfort" }));
    expect(day.on).toEqual({ month: 5, day: 8 });
    expect(withBrowserFilter(PLAIN_SHOW_LIST, day).on).toBe("05-08");
    expect(withBrowserFilter(PLAIN_SHOW_LIST, NO_BROWSER_FILTER).on).toBe("");
    // The server loads every show for it, as for a date: the browser hides the rest.
    expect(serverQueryOf(parseShowListQuery({ on: "05-08", song: "Tiger Rose" }))).toMatchObject({ on: "", song: "Tiger Rose" });
    expect(sameFilter(day, { ...day, on: { month: 5, day: 9 } })).toBe(false);
    // The address keeps the fixed orders: the groups' order and the kinds' order.
    const back = withBrowserFilter(query, { ...filter, kinds: ["spoken", "concerts"], bands: ["comfort", "robert-hunter"] });
    expect([back.band, back.kind, back.place, back.date]).toEqual([["robert-hunter", "comfort"], ["concerts", "spoken"], "Testville", "1976-1978"]);
    expect(sameFilter({ ...NO_BROWSER_FILTER, kinds: ["concerts", "studio", "interviews", "spoken"] }, NO_BROWSER_FILTER)).toBe(true);
    expect(sameFilter(dated("1977-1979"), dated("1977--1979"))).toBe(true);
    expect(sameFilter(dated("1978"), dated("1978-05"))).toBe(false);
  });

  it("shows a chip only for a filter that a link sets, its address keeping the pills", () => {
    // Every readable date is the Dates pill's (HSA-631), a month and a day of any year too (HSA-672).
    expect(linkChips({ ...PLAIN_SHOW_LIST, date: "1978-05", band: ["comfort"], rec: true })).toEqual([]);
    expect(linkChips({ ...PLAIN_SHOW_LIST, on: "05-08" })).toEqual([]);
    expect(linkChips({ ...PLAIN_SHOW_LIST, on: "13-45" }).map((chip) => chip.label)).toEqual(["On “13-45”"]);
    const chips = linkChips({ ...PLAIN_SHOW_LIST, date: "1978-13", song: "Tiger Rose", band: ["comfort"], kind: ["concerts"] });
    expect(chips.map((chip) => chip.label)).toEqual(["Date: “1978-13”", "Song: Tiger Rose"]);
    expect(chips[1].href).toBe("/shows?band=comfort&date=1978-13&kind=concerts");
  });
});

describe("the show list's address follows its filter (HSA-631)", () => {
  const comfort = { ...NO_BROWSER_FILTER, bands: ["comfort" as const], rec: true };

  it("writes the date span as the path, and the other filters in the query", () => {
    expect(listFilterHref(NO_BROWSER_FILTER)).toBe("/shows");
    expect(listFilterHref(comfort)).toBe("/shows?band=comfort&rec=1");
    expect(listFilterHref({ ...comfort, dates: yearPeriod(1979) })).toBe("/shows/1979?band=comfort&rec=1");
    expect(listFilterHref(dated("1978-05"))).toBe("/shows/1978-05");
    expect(listFilterHref(dated("1978-05-13"))).toBe("/shows/1978-05-13");
    expect(listFilterHref({ ...comfort, dates: yearsPeriod(1977, 1979) })).toBe("/shows/1977-1979?band=comfort&rec=1");
    expect(listFilterHref(dated("1977--1979"))).toBe("/shows/1977-1979");
    expect(listFilterHref(dated("1978-05--1978-08"))).toBe("/shows/1978-05--1978-08");
    expect(listFilterHref(dated("1977--1978-08"))).toBe("/shows/1977--1978-08");
  });

  it("reads the filter from the path first, then the query", () => {
    const query = parseShowListQuery({ band: ["comfort"], rec: "1", date: "1990" });
    expect(listFilterOf("/shows/1979", query)).toEqual({ ...comfort, dates: yearPeriod(1979) });
    expect(listFilterOf("/shows/1977-1979", query)).toEqual({ ...comfort, dates: yearsPeriod(1977, 1979) });
    expect(listFilterOf("/shows", query)).toEqual({ ...comfort, dates: yearPeriod(1990) });
    expect(listFilterOf("/shows", parseShowListQuery({}))).toEqual(NO_BROWSER_FILTER);
    // Next.js draws the page at its internal route.
    expect(listFilterOf("/years/1978-05", parseShowListQuery({}))).toEqual(dated("1978-05"));
  });

  it("reads each form back from the address it writes", () => {
    for (const text of ["1979", "1978-05", "1978-05-13", "1977-1979", "1978-05--1978-08"]) {
      const filter = { ...comfort, dates: parsePeriod(text) };
      const href = listFilterHref(filter);
      const [path, search] = href.split("?");
      expect(listFilterOf(path, parseShowListQuery(Object.fromEntries(new URLSearchParams(search)))), href).toEqual(filter);
    }
  });

  it("takes only a period's own text as a list path", () => {
    expect(periodOfPath("/shows/1978")).toEqual(yearPeriod(1978));
    expect(periodOfPath("/shows/1977--1979")).toBeNull();
    expect(periodOfPath("/shows/1978--1978")).toBeNull();
    expect(periodOfPath("/shows/some-show")).toBeNull();
    expect(periodOfPath("/shows")).toBeNull();
  });

  it("steps a year to the nearest years with shows, and a month or day by one", () => {
    const years = [1975, 1978, 1983];
    expect(periodSteps(yearPeriod(1978), years)).toEqual({ before: yearPeriod(1975), after: yearPeriod(1983) });
    expect(periodSteps(yearPeriod(1975), years)).toEqual({ before: null, after: yearPeriod(1978) });
    expect(periodSteps(yearPeriod(1983), years).after).toBeNull();
    const may = periodSteps(monthPeriod(1978, 5), years);
    expect([may.before?.from.month, may.after?.from.month]).toEqual([4, 6]);
  });
});

describe("show facts packed for the browser (HSA-600)", () => {
  it("unpacks to the same facts, dates full, partial and unknown, and a large id", () => {
    const shows: ShowFlags[] = [...FLAGS, { id: 98765, year: null, month: null, day: null, group: "guest-appearances", kind: "studio", spoken: true, rec: true, setlist: false }];
    expect(unpackFlags(packFlags(shows))).toEqual(shows);
    expect(unpackFlags(packFlags([]))).toEqual([]);
  });

  it("sends a short word per show, not a labelled record", () => {
    expect(packFlags(FLAGS.slice(0, 3))).toBe("1.19780513.0o011 2.1978.2o000 3.198002.0i000");
  });
});
