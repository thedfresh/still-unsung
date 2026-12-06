import { describe, expect, it } from "vitest";
import { notesStayWords, showAddressWords } from "./evidence";

describe("showAddressWords", () => {
  it("says the address will say the page was removed, and says nothing for a show with no address", () => {
    expect(showAddressWords("1980-11-14")).toBe("Its address /shows/1980-11-14 will then say the page was removed.");
    expect(showAddressWords(null)).toBeNull();
  });
});

describe("notesStayWords", () => {
  it("says where a note that stays is also carried", () => {
    expect(notesStayWords(1, ["Invented Bob"])).toBe("1 note stays: it is also on Invented Bob");
    expect(notesStayWords(2, ["A", "B"])).toBe("2 notes stay: they are also on A; B");
  });
});
