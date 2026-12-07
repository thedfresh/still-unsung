import { describe, expect, it } from "vitest";
import { certaintyNote, certaintyWords, dateInWords, publicCertaintyNote, publicCertaintyWords } from "./dates";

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
