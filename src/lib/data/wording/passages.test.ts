import { describe, expect, it } from "vitest";
import { isOpeningWords, isPassageCode, passageWords } from "@/lib/data/wording";
import { passage } from "@/lib/shows/test-objects";

describe("isPassageCode", () => {
  it("knows a code from words", () => {
    for (const code of ["V3", "C", "CH2", "B1a", "v 2", "3"]) expect(isPassageCode(code), code).toBe(true);
    for (const words of ["When they come to take you down", "verse 2", "chorus", "Shake it up now"]) {
      expect(isPassageCode(words), words).toBe(false);
    }
  });
});

describe("passageWords", () => {
  it("shows the label when it is words", () => {
    expect(passageWords(passage("When they come to take you down"))).toBe("When they come to take you down");
    expect(passageWords(passage("verse 2", { role: "VERSE" }))).toBe("verse 2");
  });

  it("never shows a code: the shown wording first, else the role and number", () => {
    expect(passageWords(passage("V3", { role: "VERSE", shownWording: "In spite of all you gained" }))).toBe("In spite of all you gained");
    expect(passageWords(passage("V3", { role: "VERSE" }))).toBe("verse 3");
    expect(passageWords(passage("C2", { role: "CHORUS" }))).toBe("chorus");
    expect(passageWords(passage("X7"))).toBe("passage 7");
    expect(passageWords(passage("B"))).toBe("passage");
  });

  it("tells opening words from a plain label", () => {
    expect(isOpeningWords(passage("When they come to take you down"))).toBe(true);
    expect(isOpeningWords(passage("V3", { shownWording: "In spite of all" }))).toBe(true);
    expect(isOpeningWords(passage("V3", { role: "VERSE" }))).toBe(false);
    expect(isOpeningWords(passage("verse 2"))).toBe(false);
  });

  it("names a private passage without its label", () => {
    expect(passageWords(passage("x", { label: null }))).toBe("a passage that is not public");
  });
});
