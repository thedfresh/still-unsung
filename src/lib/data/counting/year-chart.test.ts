import { describe, expect, it } from "vitest";
import { CHART_FIRST_YEAR, CHART_LAST_YEAR, yearChart, type ChartRow } from "./year-chart";

/** `count` rows spread over `years` different years from 1970, all Robert Hunter's. */
function rows(count: number, years: number): ChartRow[] {
  return Array.from({ length: count }, (_, i) => ({ year: 1970 + (i % years), group: "robert-hunter" }));
}

describe("yearChart: the rule for when a song page shows it", () => {
  it("needs 20 rows: 19 rows in eight years have no chart, 20 have one", () => {
    expect(yearChart(rows(19, 8))).toBeNull();
    expect(yearChart(rows(20, 8))).not.toBeNull();
  });

  it("needs eight different years: 30 rows in seven years have no chart, in eight they have one", () => {
    expect(yearChart(rows(30, 7))).toBeNull();
    expect(yearChart(rows(30, 8))).not.toBeNull();
  });

  it("leaves out a row with no year: 19 dated rows and one undated have no chart", () => {
    expect(yearChart([...rows(19, 10), { year: null, group: "comfort" }])).toBeNull();
    const chart = yearChart([...rows(20, 10), { year: null, group: "comfort" }])!;
    expect(chart.years.reduce((sum, year) => sum + year.total, 0)).toBe(20);
    expect(chart.years.some((year) => year.parts.some((part) => part.group === "comfort"))).toBe(false);
  });
});

describe("yearChart: the bars", () => {
  it("has one bar for each year from 1961 to 2015, empty years too", () => {
    const chart = yearChart(rows(20, 10))!;
    expect(chart.years).toHaveLength(CHART_LAST_YEAR - CHART_FIRST_YEAR + 1);
    expect(chart.years[0]).toEqual({ year: 1961, total: 0, parts: [] });
    expect(chart.years.at(-1)?.year).toBe(2015);
  });

  it("stacks a year's rows by band group, in the band-group order, and names the highest total", () => {
    const chart = yearChart([...rows(20, 10), { year: 1978, group: "comfort" }, { year: 1978, group: "comfort" }, { year: 1978, group: "roadhog" }])!;
    const year = chart.years.find((one) => one.year === 1978)!;
    expect(year.parts).toEqual([
      { group: "robert-hunter", count: 2 },
      { group: "roadhog", count: 1 },
      { group: "comfort", count: 2 },
    ]);
    expect(year.total).toBe(5);
    expect(chart.highest).toBe(5);
  });
});
