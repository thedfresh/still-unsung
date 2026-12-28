import { describe, expect, it } from "vitest";
import { certaintyNote, certaintyWords, dateInSentence, dateInWords, publicCertaintyNote, publicCertaintyWords, publicDate } from "./dates";

describe("certainty on a public page", () => {
  it("flags only possible and not known", () => {
    expect(publicCertaintyWords("CONFIRMED")).toBeNull();
    expect(publicCertaintyWords("PROBABLE")).toBeNull();
    expect(publicCertaintyWords("POSSIBLE")).toBe("possible");
    expect(publicCertaintyWords("UNKNOWN")).toBe("not known");
    expect(publicCertaintyWords(null)).toBeNull();
  });

  it("gives a note for the flagged values only", () => {
    expect(publicCertaintyNote("CONFIRMED")).toBe("");
    expect(publicCertaintyNote("PROBABLE")).toBe("");
    expect(publicCertaintyNote("POSSIBLE")).toBe(" (possible)");
    expect(publicCertaintyNote("UNKNOWN")).toBe(" (not known)");
  });
});

describe("certainty in the admin and the editors", () => {
  it("keeps every value except confirmed", () => {
    expect(certaintyWords("CONFIRMED")).toBeNull();
    expect(certaintyWords("PROBABLE")).toBe("probable");
    expect(certaintyWords("POSSIBLE")).toBe("possible");
    expect(certaintyWords("UNKNOWN")).toBe("not known");
    expect(certaintyNote("PROBABLE")).toBe(" (probable)");
    expect(certaintyNote("CONFIRMED")).toBe("");
  });

  it("still says probable in a date for the admin", () => {
    const row = { dateYear: 1980, dateMonth: 11, dateDay: 14, dateEndYear: null, dateEndMonth: null, dateEndDay: null, dateAsWritten: null, dateCertainty: "PROBABLE" };
    expect(dateInWords(row)).toBe("1980-11-14 (probable)");
  });
});

describe("how dates read on the public pages (HSA-650, item 225)", () => {
  const base = { dateAsWritten: null, dateCertainty: "CONFIRMED", dateEndYear: null, dateEndMonth: null, dateEndDay: null };
  const range = (end: [number | null, number | null, number | null], start: [number, number | null, number | null] = [1963, 5, 17]) =>
    ({ ...base, dateYear: start[0], dateMonth: start[1], dateDay: start[2], dateEndYear: end[0], dateEndMonth: end[1], dateEndDay: end[2] });

  it("says a range's month and year once", () => {
    expect(publicDate(range([1963, 5, 19])).text).toBe("May 17–19, 1963");
    expect(publicDate(range([1963, 6, 2])).text).toBe("May 17 – June 2, 1963");
    expect(publicDate(range([1964, 1, 2], [1963, 12, 30])).text).toBe("December 30, 1963 – January 2, 1964");
    expect(publicDate(range([1963, 7, null], [1963, 5, null])).text).toBe("May–July 1963");
    expect(publicDate(range([1964, null, null], [1963, null, null])).text).toBe("1963–1964");
  });

  it("keeps a day that only one end has, and does not repeat the year", () => {
    expect(publicDate(range([1963, 6, null])).text).toBe("May 17, 1963 – June 1963");
    expect(publicDate(range([1963, 6, 2], [1963, 5, null])).text).toBe("May 1963 – June 2, 1963");
    expect(publicDate(range([1963, 5, null], [1963, null, null])).text).toBe("1963");
    expect(publicDate(range([1963, null, null], [1963, 5, null])).text).toBe("1963");
  });

  it("uses the site's own words for a date of unknown certainty", () => {
    expect(dateInSentence({ ...base, dateYear: 1961, dateMonth: 7, dateDay: null, dateCertainty: "UNKNOWN" })).toBe("in July 1961, date not known");
  });

  it("puts a date in a sentence with its preposition and its doubt", () => {
    expect(dateInSentence({ ...base, dateYear: 1963, dateMonth: 5, dateDay: 17 })).toBe("on May 17, 1963");
    expect(dateInSentence({ ...base, dateYear: 1963, dateMonth: null, dateDay: null, dateAsWritten: "Summer 1963" })).toBe("in Summer 1963");
    expect(dateInSentence({ ...base, dateYear: 1961, dateMonth: 7, dateDay: null, dateCertainty: "POSSIBLE" })).toBe("possibly in July 1961");
    expect(dateInSentence({ ...base, dateYear: 1961, dateMonth: 7, dateDay: 4, dateCertainty: "POSSIBLE" })).toBe("possibly on July 4, 1961");
    expect(dateInSentence({ ...base, dateYear: 1961, dateMonth: 7, dateDay: 4, dateCertainty: "PROBABLE" })).toBe("on July 4, 1961");
  });
});
