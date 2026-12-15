import { describe, expect, it } from "vitest";
import { utcMinute } from "./utc-minute";

describe("a moment in UTC (HSA-541)", () => {
  it("gives the date and the minute, with no seconds", () => {
    expect(utcMinute(new Date("2026-03-04T05:06:59.999Z"))).toBe("2026-03-04 05:06 UTC");
  });

  it("reads a moment that came as text", () => {
    expect(utcMinute("2026-03-04T23:59:00.000Z")).toBe("2026-03-04 23:59 UTC");
  });
});
