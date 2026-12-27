import { describe, expect, it } from "vitest";
import { utcDayRange } from "./utc-day";

describe("utcDayRange", () => {
  it("runs from the first moment of the first day to the last moment of the last day, in UTC", () => {
    const range = utcDayRange("2026-12-21", "2026-12-26");
    expect(range.from?.toISOString()).toBe("2026-12-21T00:00:00.000Z");
    expect(range.to?.toISOString()).toBe("2026-12-26T23:59:59.999Z");
  });

  it("takes one bound, or none", () => {
    expect(utcDayRange("2026-12-21")).toEqual({ from: new Date("2026-12-21T00:00:00.000Z"), to: undefined });
    expect(utcDayRange(undefined, "2026-12-21").from).toBeUndefined();
    expect(utcDayRange()).toEqual({ from: undefined, to: undefined });
  });

  it("takes one day as a range", () => {
    const range = utcDayRange("2026-12-21", "2026-12-21");
    expect(range.to!.getTime() - range.from!.getTime()).toBe(24 * 60 * 60 * 1000 - 1);
  });

  it("refuses a date that is not on the calendar, a wrong shape and a range that runs backward", () => {
    expect(() => utcDayRange("2026-02-31")).toThrow('"from" must be a date as YYYY-MM-DD');
    expect(() => utcDayRange(undefined, "21 December")).toThrow('"to" must be a date as YYYY-MM-DD');
    expect(() => utcDayRange("2026-12-26", "2026-12-21")).toThrow('"from" (2026-12-26) is after "to" (2026-12-21).');
  });
});
