import { describe, expect, it } from "vitest";
import { LEAST_BAR_PERCENT, barPercent } from "./bar-scale";

describe("the scale of the homepage's year bars", () => {
  it("fills the height for the tallest year and scales the others to it", () => {
    expect(barPercent(108, 108)).toBe(100);
    expect(barPercent(54, 108)).toBe(50);
    expect(barPercent(27, 108)).toBe(25);
  });

  it("gives a year with one show the lowest visible bar", () => {
    expect(barPercent(1, 108)).toBe(LEAST_BAR_PERCENT);
    expect(barPercent(1, 1000)).toBe(LEAST_BAR_PERCENT);
    expect(LEAST_BAR_PERCENT).toBeGreaterThan(0);
  });

  it("fills the height when every year has one show, and draws nothing for no show", () => {
    expect(barPercent(1, 1)).toBe(100);
    expect(barPercent(0, 108)).toBe(0);
    expect(barPercent(3, 0)).toBe(0);
  });

  it("never goes above the full height", () => {
    expect(barPercent(200, 108)).toBe(100);
  });
});
