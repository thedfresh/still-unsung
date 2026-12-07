import { describe, expect, it } from "vitest";
import { adminCertaintyNote, adminCertaintyWords, certaintyNote, certaintyWords, dateInWords } from "./dates";

describe("certainty on a public page", () => {
  it("flags only possible and not known", () => {
    expect(certaintyWords("CONFIRMED")).toBeNull();
    expect(certaintyWords("PROBABLE")).toBeNull();
    expect(certaintyWords("POSSIBLE")).toBe("possible");
    expect(certaintyWords("UNKNOWN")).toBe("not known");
    expect(certaintyWords(null)).toBeNull();
  });

  it("gives a note for the flagged values only", () => {
    expect(certaintyNote("CONFIRMED")).toBe("");
    expect(certaintyNote("PROBABLE")).toBe("");
    expect(certaintyNote("POSSIBLE")).toBe(" (possible)");
    expect(certaintyNote("UNKNOWN")).toBe(" (not known)");
  });
});

describe("certainty in the admin", () => {
  it("keeps every value except confirmed", () => {
    expect(adminCertaintyWords("CONFIRMED")).toBeNull();
    expect(adminCertaintyWords("PROBABLE")).toBe("probable");
    expect(adminCertaintyWords("POSSIBLE")).toBe("possible");
    expect(adminCertaintyWords("UNKNOWN")).toBe("not known");
    expect(adminCertaintyNote("PROBABLE")).toBe(" (probable)");
    expect(adminCertaintyNote("CONFIRMED")).toBe("");
  });

  it("still says probable in a date for the admin", () => {
    const row = { dateYear: 1980, dateMonth: 11, dateDay: 14, dateEndYear: null, dateEndMonth: null, dateEndDay: null, dateAsWritten: null, dateCertainty: "PROBABLE" };
    expect(dateInWords(row)).toBe("1980-11-14 (probable)");
  });
});
