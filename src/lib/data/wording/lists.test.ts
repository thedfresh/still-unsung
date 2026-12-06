import { describe, expect, it } from "vitest";
import { membershipText, songCountCell, yearBarsText, yearShowsText, yearSpanText } from "@/lib/data/wording";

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

describe("the dates of a band membership", () => {
  const none = { dateYear: null, dateMonth: null, dateDay: null, dateEndYear: null, dateEndMonth: null, dateEndDay: null, dateAsWritten: null, dateCertainty: "EXACT" };
  it("say nothing when the membership has no dates", () => {
    expect(membershipText(none)).toBe("");
  });

  it("keep the dates when they exist", () => {
    expect(membershipText({ ...none, dateYear: 1977, dateEndYear: 1978 })).toContain("1977");
  });
});

describe("the years of a record's shows", () => {
  it("give a span, one year, or nothing", () => {
    expect(yearSpanText(1977, 1980)).toBe("1977–1980");
    expect(yearSpanText(1977, 1977)).toBe("1977");
    expect(yearSpanText(null, 1979)).toBe("1979");
    expect(yearSpanText(null, null)).toBeNull();
  });
});

describe("the song count in a table cell", () => {
  it("gives the songs, then the fragments, by the counting rules", () => {
    expect(songCountCell({ songs: 12, fragments: [] })).toBe("12");
    expect(songCountCell({ songs: 12, fragments: [{ title: "A", aborted: false }] })).toBe("12 + 1 fragment");
    expect(songCountCell({ songs: 0, fragments: [{ title: "A", aborted: false }, { title: null, aborted: true }] })).toBe("2 fragments");
    expect(songCountCell({ songs: 0, fragments: [] })).toBe("—");
  });
});
