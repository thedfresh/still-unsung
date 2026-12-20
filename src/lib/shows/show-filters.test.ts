import { describe, expect, it } from "vitest";
import { PLAIN_SHOW_LIST } from "./show-list";
import { browserFilterOf, kindCounts, linkChips, NO_BROWSER_FILTER, packFlags, periodFilterHref, periodFilterOf, pillWords, sameFilter, shownIds, showsWithYearsHref, unpackFlags, withBrowserFilter, yearBars, yearChoiceWords, yearChoices, type ShowFlags } from "./show-filters";
import { monthPeriod, periodSteps, yearPeriod } from "./period";
import { parseShowListQuery } from "@/lib/validation/show-list";

/** Five invented shows: two concerts, an interview, a reading, a studio session of readings. */
const FLAGS: ShowFlags[] = [
  { id: 1, year: 1978, group: "robert-hunter", kind: "other", spoken: false, rec: true, setlist: true },
  { id: 2, year: 1978, group: "comfort", kind: "other", spoken: false, rec: false, setlist: false },
  { id: 3, year: 1980, group: "robert-hunter", kind: "interview", spoken: false, rec: false, setlist: false },
  { id: 4, year: 1982, group: "robert-hunter", kind: "other", spoken: true, rec: false, setlist: true },
  { id: 5, year: null, group: "ad-hoc", kind: "studio", spoken: true, rec: true, setlist: true },
];

describe("the pill row's filters (HSA-593)", () => {
  it("lists every show with no filter, and the shows that pass with one", () => {
    expect([...shownIds(FLAGS, NO_BROWSER_FILTER)]).toEqual([1, 2, 3, 4, 5]);
    expect([...shownIds(FLAGS, { ...NO_BROWSER_FILTER, kinds: ["spoken"] })]).toEqual([4, 5]);
    expect([...shownIds(FLAGS, { ...NO_BROWSER_FILTER, kinds: ["concerts"], rec: true })]).toEqual([1]);
    expect([...shownIds(FLAGS, { ...NO_BROWSER_FILTER, years: { from: 1978, to: 1980 }, bands: ["robert-hunter"] })]).toEqual([1, 3]);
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

  it("draws a bar for every year of the span, counted under every filter but the years; a year with no show is a gap", () => {
    expect(yearBars(FLAGS, { ...NO_BROWSER_FILTER, years: { from: 1980, to: 1980 }, setlist: true }, { first: 1978, last: 1982 })).toEqual([
      { year: 1978, count: 1, hasShows: true },
      { year: 1979, count: 0, hasShows: false },
      { year: 1980, count: 0, hasShows: true },
      { year: 1981, count: 0, hasShows: false },
      { year: 1982, count: 1, hasShows: true },
    ]);
  });

  it("lists only the years with shows in the year pickers, each with its count under every filter but the years (HSA-618)", () => {
    const choices = yearChoices(FLAGS, { ...NO_BROWSER_FILTER, years: { from: 1980, to: 1980 }, setlist: true });
    expect(choices).toEqual([
      { year: 1978, count: 1 },
      { year: 1980, count: 0 },
      { year: 1982, count: 1 },
    ]);
    expect(choices.map(yearChoiceWords)).toEqual(["1978 (1)", "1980 (0)", "1982 (1)"]);
    expect(yearChoices(FLAGS, NO_BROWSER_FILTER).map(yearChoiceWords)).toEqual(["1978 (2)", "1980 (1)", "1982 (1)"]);
    // An old address's span may end in a year with no show: the pickers keep it, at 0.
    expect(yearChoices(FLAGS, NO_BROWSER_FILTER, [1975, 1980]).map((one) => one.year)).toEqual([1975, 1978, 1980, 1982]);
  });

  it("names a pill's value when it is in use", () => {
    expect(pillWords(NO_BROWSER_FILTER)).toEqual({ years: "Years", bands: "Band", kinds: "Kind of show" });
    expect(pillWords({ ...NO_BROWSER_FILTER, years: { from: 1976, to: 1978 }, bands: ["comfort"], kinds: ["studio"] })).toEqual({ years: "1976–1978", bands: "Comfort", kinds: "Studio sessions" });
    expect(pillWords({ ...NO_BROWSER_FILTER, years: { from: 1978, to: 1978 }, bands: ["comfort", "roadhog"], kinds: ["concerts", "spoken"] })).toEqual({ years: "1978", bands: "2 bands", kinds: "2 kinds" });
    expect(pillWords({ ...NO_BROWSER_FILTER, kinds: ["concerts", "studio", "interviews", "spoken"] }).kinds).toBe("Kind of show");
  });

  it("reads the address into the pills and writes the pills back, keeping a link's filters", () => {
    const query = parseShowListQuery({ date: "1976--1978", band: ["roadhog", "comfort"], kind: "studio", rec: "1", place: "Testville" });
    const filter = browserFilterOf(query);
    expect(filter).toEqual({ years: { from: 1976, to: 1978 }, bands: ["roadhog", "comfort"], kinds: ["studio"], rec: true, setlist: false });
    // The address keeps the fixed orders: the groups' order and the kinds' order.
    const back = withBrowserFilter(query, { ...filter, kinds: ["spoken", "concerts"], bands: ["comfort", "robert-hunter"] });
    expect([back.band, back.kind, back.place, back.date]).toEqual([["robert-hunter", "comfort"], ["concerts", "spoken"], "Testville", "1976--1978"]);
    expect(sameFilter({ ...NO_BROWSER_FILTER, kinds: ["concerts", "studio", "interviews", "spoken"] }, NO_BROWSER_FILTER)).toBe(true);
  });

  it("shows a chip only for a filter that a link sets, its address keeping the pills", () => {
    expect(linkChips({ ...PLAIN_SHOW_LIST, date: "1976--1978", band: ["comfort"], rec: true })).toEqual([]);
    const chips = linkChips({ ...PLAIN_SHOW_LIST, date: "1978-05", song: "Tiger Rose", band: ["comfort"], kind: ["concerts"] });
    expect(chips.map((chip) => chip.label)).toEqual(["Date: May 1978", "Song: Tiger Rose"]);
    expect(chips[1].href).toBe("/shows?band=comfort&date=1978-05&kind=concerts");
  });
});

describe("a period page's pill row (HSA-594)", () => {
  it("reads the address's filters but never its date: the page is the period", () => {
    const query = parseShowListQuery({ band: ["comfort"], date: "1980", setlist: "1" });
    expect(periodFilterOf(query)).toEqual({ ...NO_BROWSER_FILTER, bands: ["comfort"], setlist: true });
  });

  it("keeps the filters on the page's address and on a step, and carries them to the shows page with the years", () => {
    const filter = { ...NO_BROWSER_FILTER, years: { from: 1970, to: 1971 }, bands: ["comfort" as const], rec: true };
    expect(periodFilterHref("/shows/1978", NO_BROWSER_FILTER)).toBe("/shows/1978");
    expect(periodFilterHref("/shows/1978", filter)).toBe("/shows/1978?band=comfort&rec=1");
    expect(showsWithYearsHref(filter, { from: 1976, to: 1979 })).toBe("/shows?band=comfort&date=1976--1979&rec=1");
    expect(showsWithYearsHref(NO_BROWSER_FILTER, null)).toBe("/shows");
  });

  it("steps a year page to the nearest years with shows, and a month or day page by one", () => {
    const years = [1975, 1978, 1983];
    expect(periodSteps(yearPeriod(1978), years)).toEqual({ before: yearPeriod(1975), after: yearPeriod(1983) });
    expect(periodSteps(yearPeriod(1975), years)).toEqual({ before: null, after: yearPeriod(1978) });
    expect(periodSteps(yearPeriod(1983), years).after).toBeNull();
    const may = periodSteps(monthPeriod(1978, 5), years);
    expect([may.before?.from.month, may.after?.from.month]).toEqual([4, 6]);
  });
});

describe("show facts packed for the browser (HSA-600)", () => {
  it("unpacks to the same facts, a show with no known year and a large id included", () => {
    const shows: ShowFlags[] = [...FLAGS, { id: 98765, year: null, group: "guest-appearances", kind: "studio", spoken: true, rec: true, setlist: false }];
    expect(unpackFlags(packFlags(shows))).toEqual(shows);
    expect(unpackFlags(packFlags([]))).toEqual([]);
  });

  it("sends a short word per show, not a labelled record", () => {
    expect(packFlags(FLAGS.slice(0, 1))).toBe("1.1978.0o011");
  });
});
