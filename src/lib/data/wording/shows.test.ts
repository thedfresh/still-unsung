import { describe, expect, it } from "vitest";
import type { PublicDateParts, PublicShow } from "@/lib/data/public/show-types";
import { jsonLdText } from "@/lib/json-ld";
import { show as baseShow, set, song } from "@/lib/shows/test-objects";
import {
  headingDate,
  listDateText,
  hunterAbsentNote,
  hunterPartNote,
  incompleteNote,
  dateDoubt,
  publicDateMark,
  placeLineText,
  publicDate,
  showBillText,
  showBillWords,
  setTypeWords,
  showCardKind,
  showFacts,
  showNotice,
  showSummary,
  showTypeKind,
  showTypeNote,
} from "@/lib/data/wording";

describe("the page's notes on a show", () => {
  it("say the show type, Hunter's part and an incomplete setlist only when they are not the usual", () => {
    expect(hunterAbsentNote(false)).toBeNull();
    expect(hunterAbsentNote(true)).toBe("Hunter did not perform at this show");
    expect(showTypeNote("Public performance")).toBeNull();
    expect(showTypeNote("Public Performance")).toBeNull();
    expect(showTypeNote(" public performance ")).toBeNull();
    expect(showTypeNote("Radio session")).toBe("Radio session");
    expect(hunterPartNote("CONFIRMED")).toBeNull();
    expect(hunterPartNote("PROBABLE")).toBeNull();
    expect(hunterPartNote("POSSIBLE")).toBe("It is not certain that Hunter performed at this show");
    expect(hunterPartNote("UNKNOWN")).toBe("It is not known whether Hunter performed at this show");
    expect(incompleteNote(null)).toBeNull();
    expect(incompleteNote("Inferred from the tape")).toBe("Setlist incomplete: inferred from the tape");
  });

  it("know a studio session and an interview by the show type's name, in any case", () => {
    expect(showTypeKind("Studio Session")).toBe("studio");
    expect(showTypeKind(" studio session ")).toBe("studio");
    expect(showTypeKind("Interview")).toBe("interview");
    expect(showTypeKind("Public Performance")).toBe("other");
    expect(showTypeKind("Radio session")).toBe("other");
  });
});

const date = (over: Partial<PublicDateParts> = {}): PublicDateParts => ({
  dateYear: 1980,
  dateMonth: 11,
  dateDay: 14,
  dateEndYear: null,
  dateEndMonth: null,
  dateEndDay: null,
  dateAsWritten: null,
  dateCertainty: "CONFIRMED",
  ...over,
});

const show = (over: Partial<PublicShow> = {}): PublicShow => baseShow({ date: date(), ...over });

describe("publicDate", () => {

  it("writes a partial date with only what is known", () => {
    expect(publicDate(date({ dateDay: null }))).toEqual({ text: "November 1980", iso: "1980-11" });
    expect(publicDate(date({ dateMonth: null, dateDay: null }))).toEqual({ text: "1980", iso: "1980" });
  });

  it("gives no ISO value for a date that is not confirmed, and says so in words", () => {
    expect(publicDate(date({ dateCertainty: "POSSIBLE" }))).toEqual({ text: "November 14, 1980 (possible)", iso: null });
    expect(publicDate(date({ dateCertainty: "PROBABLE" }))).toEqual({ text: "November 14, 1980", iso: null });
  });

  it("shows the date as written in place of the built date", () => {
    const written = date({ dateMonth: 10, dateDay: null, dateAsWritten: "October–December 1974" });
    expect(publicDate({ ...written, dateYear: 1974 }).text).toBe("October–December 1974");
    expect(headingDate({ ...written, dateYear: 1974 })).toBe("October–December 1974");
  });
});

describe("listDateText", () => {
  it("gives the quotable form in a grid or list, never the date as written, with a range end (user, 2026-12-17)", () => {
    expect(listDateText(date({ dateAsWritten: "October–December 1980" }))).toBe("1980-11-14");
    expect(listDateText(date({ dateMonth: 10, dateDay: null, dateEndYear: 1980, dateEndMonth: 12 }))).toBe("1980-10 to 1980-12");
    expect(listDateText(date({ dateAsWritten: null }))).toBe("1980-11-14");
  });
});

describe("headingDate", () => {
  it("writes the ISO date as far as it is known, with a range's end and the doubt in words", () => {
    expect(headingDate(date())).toBe("1980-11-14");
    expect(headingDate(date({ dateDay: null, dateCertainty: "POSSIBLE" }))).toBe("1980-11 (possible)");
    expect(headingDate(date({ dateEndYear: 1980, dateEndMonth: 11, dateEndDay: 16 }))).toBe("1980-11-14 to 1980-11-16");
    expect(headingDate(date({ dateYear: null, dateMonth: null, dateDay: null, dateAsWritten: "Fall" }))).toBe("Fall (date as written)");
  });
});

describe("the facts under a show's heading", () => {
  it("give each incomplete reason once, no count of songs, and never claim a complete setlist", () => {
    const sets = [set([song(1, "Alpha"), song(2, "Beta")], { incompleteReason: "Tape cuts" }), set([song(3, "Gamma")], { incompleteReason: "Tape cuts" })];
    expect(showFacts(show({ sets }))).toEqual(["Setlist incomplete: tape cuts"]);
    expect(showFacts(show())).toEqual([]);
  });

  it("say the bill, with the doubt of an act", () => {
    const bill = [
      { id: 1, role: "opener", name: "Invented Act", certainty: "CONFIRMED" as const },
      { id: 2, role: "co-bill", name: "Other Act", certainty: "PROBABLE" as const },
      { id: 3, role: "co-bill", name: "Third Act", certainty: "POSSIBLE" as const },
    ];
    const both = show({ bill });
    expect(showBillWords(both)).toBe("Bill: Invented Act (opener), Other Act (co-bill), Third Act (co-bill, possible)");
    expect(showBillWords(show())).toBeNull();
  });
});

describe("showSummary", () => {
  it("names the performer, the place and the date, and says it is the archive's record", () => {
    expect(showSummary(show())).toBe(
      "The archive records a show by Robert Hunter at Test Hall on November 14, 1980. The archive holds no setlist for it yet.",
    );
  });

  it("puts the label (Early, Late) after the date, so two shows of one day differ", () => {
    for (const label of ["Early", "Late"]) {
      const labeled = show({ timeParts: { ...show().timeParts, label } });
      expect(showSummary(labeled)).toContain(`on November 14, 1980 (${label}).`);
    }
  });
});

describe("show JSON-LD", () => {

  it("escapes < so a value cannot close the script tag", () => {
    expect(jsonLdText({ name: "</script><b>" })).not.toContain("<");
  });
});

describe("showNotice", () => {
  it("marks a canceled, a spurious and a Hunter-absent show, and no other", () => {
    expect(showNotice({ status: "CANCELED", hunterAbsent: false })).toBe("Canceled");
    expect(showNotice({ status: "SPURIOUS", hunterAbsent: false })).toMatch(/did not take place/);
    expect(showNotice({ status: "TOOK_PLACE", hunterAbsent: true })).toBe("Hunter did not perform at this show");
    expect(showNotice({ status: "TOOK_PLACE", hunterAbsent: false })).toBeNull();
  });
});

describe("placeLineText", () => {
  it("puts the certainty after the venue only, so a screen reader hears 'Hall (possible), Town, ST'", () => {
    const line = [{ name: "Invented Hall" }, { name: "Testburg" }, { name: "ZZ" }];
    expect(placeLineText(line, "POSSIBLE")).toBe("Invented Hall (possible), Testburg, ZZ");
    expect(placeLineText(line, "PROBABLE")).toBe("Invented Hall, Testburg, ZZ");
    expect(placeLineText(line, "CONFIRMED")).toBe("Invented Hall, Testburg, ZZ");
    expect(placeLineText(line)).toBe("Invented Hall, Testburg, ZZ");
    expect(placeLineText([], "PROBABLE")).toBe("");
  });
});

describe("the year list's card words", () => {
  it("says a show's bill: who Hunter opened for, then who else was on it", () => {
    expect(showBillText({ openedFor: ["Big Band"], with: [] })).toBe("Opened for Big Band");
    expect(showBillText({ openedFor: [], with: ["Band A", "Band B"] })).toBe("With Band A and Band B");
    expect(showBillText({ openedFor: ["Big Band"], with: ["Band C"] })).toBe("Opened for Big Band; with Band C");
    expect(showBillText(null)).toBeNull();
  });

  it("starts an admin show's list card with the band, then the bill", () => {
    expect(showCardKind("Invented Band", { openedFor: ["Big Band"], with: [] })).toBe("Invented Band · opened for Big Band");
    expect(showCardKind("Invented Band", null)).toBe("Invented Band");
    expect(showCardKind(null, { openedFor: [], with: ["Band A"] })).toBe("With Band A");
    expect(showCardKind(null, null)).toBe("Show");
  });

  it("names the plain set type the main set, and other set types as they are", () => {
    expect(setTypeWords("Set")).toBe("Main set");
    expect(setTypeWords("Encore")).toBe("Encore");
    expect(setTypeWords("Second set")).toBe("Second set");
  });

  // User, 2026-12-23: the "?" after a date means doubt only, and its words name the fact.
  it("gives a date's mark the doubt alone: a date with no day has no mark of its own", () => {
    expect(dateDoubt({ dateCertainty: "CONFIRMED" })).toBeNull();
    expect(dateDoubt({ dateCertainty: "PROBABLE" })).toBeNull();
    expect(dateDoubt({ dateCertainty: "POSSIBLE" })).toBe("possible date");
    expect(dateDoubt({ dateCertainty: "UNKNOWN" })).toBe("date not known");
    const noDay = { dateYear: 1961, dateMonth: 7, dateDay: null, dateEndYear: null, dateEndMonth: null, dateEndDay: null, dateAsWritten: null };
    expect(publicDateMark({ ...noDay, dateCertainty: "CONFIRMED" }).doubt).toBeNull();
    expect(publicDateMark({ ...noDay, dateCertainty: "POSSIBLE" }).doubt).toBe("possible date");
  });
});
