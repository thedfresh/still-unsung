import { describe, expect, it } from "vitest";
import { buildStrip, type StripMember } from "./timeline";

const m = (label: string, y: number | null, mo: number | null, ey: number | null, emo: number | null): StripMember => ({
  label,
  dateYear: y,
  dateMonth: mo,
  dateDay: null,
  dateEndYear: ey,
  dateEndMonth: emo,
  dateEndDay: null,
});

describe("buildStrip", () => {
  it("draws a short-lived band by month", () => {
    const strip = buildStrip([m("A", 1978, 5, 1978, 8), m("B", 1978, 6, 1978, 7)], null)!;
    expect(strip.unit).toBe("month");
    expect(strip.columns).toEqual(["May 1978", "Jun 1978", "Jul 1978", "Aug 1978"]);
    expect(strip.rows).toEqual([
      { label: "A", from: 0, to: 3, openEnd: false, openStart: false },
      { label: "B", from: 1, to: 2, openEnd: false, openStart: false },
    ]);
  });

  it("draws a long-lived band by year", () => {
    const strip = buildStrip([m("A", 1975, null, 1978, null), m("B", 1977, 3, 1980, 6)], null)!;
    expect(strip.unit).toBe("year");
    expect(strip.columns).toEqual(["1975", "1976", "1977", "1978", "1979", "1980"]);
    expect(strip.rows.map((r) => [r.from, r.to])).toEqual([
      [0, 3],
      [2, 5],
    ]);
  });

  it("runs an open end to the latest show, and skips a member with no dates", () => {
    const strip = buildStrip([m("A", 1978, 1, null, null), m("None", null, null, null, null)], { year: 1978, month: null })!;
    expect(strip.columns).toHaveLength(12);
    expect(strip.rows).toEqual([{ label: "A", from: 0, to: 11, openEnd: true, openStart: false }]);
  });

  it("runs a member with an end but no start from the first column, marked as an open start", () => {
    const strip = buildStrip([m("A", 1978, 1, 1978, 6), m("B", null, null, 1978, 3)], null)!;
    expect(strip.rows).toEqual([
      { label: "A", from: 0, to: 5, openEnd: false, openStart: false },
      { label: "B", from: 0, to: 2, openEnd: false, openStart: true },
    ]);
  });

  it("is null when no member has a year", () => {
    expect(buildStrip([m("None", null, null, null, null)], { year: 1980, month: 1 })).toBeNull();
  });
});
