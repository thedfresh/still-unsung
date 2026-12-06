import { describe, expect, it } from "vitest";
import { yearBarsText, yearShowsText } from "@/lib/data/wording";

describe("the words of the homepage's year bars", () => {
  it("name a year with its number of shows", () => {
    expect(yearShowsText(1978, 108)).toBe("1978, 108 shows");
    expect(yearShowsText(1962, 1)).toBe("1962, 1 show");
  });

  it("say how many shows in how many years, and what a bar is", () => {
    expect(yearBarsText(712, 28)).toBe("712 shows in 28 years; each bar is the number of shows that year.");
    expect(yearBarsText(1, 1)).toBe("1 show in 1 year; each bar is the number of shows that year.");
  });
});
