import { describe, expect, it } from "vitest";
import { passageWords, usedAtWords, versionOfWords, wordsFromWords } from "@/lib/data/wording";
import { passage } from "@/lib/shows/test-objects";

describe("passageWords", () => {

  it("never shows a code: the shown wording first, else the role and number", () => {
    expect(passageWords(passage("V3", { role: "VERSE", shownWording: "In spite of all you gained" }))).toBe("In spite of all you gained");
    expect(passageWords(passage("V3", { role: "VERSE" }))).toBe("verse 3");
    expect(passageWords(passage("C2", { role: "CHORUS" }))).toBe("chorus");
    expect(passageWords(passage("X7"))).toBe("passage 7");
    expect(passageWords(passage("B"))).toBe("passage");
  });
});

describe("usedAtWords", () => {
  it("says where a variant is used, by the count of shows (HSA-368)", () => {
    expect(usedAtWords(0)).toBe("used at no show");
    expect(usedAtWords(1)).toBe("used at 1 show");
    expect(usedAtWords(3)).toBe("used at 3 shows");
  });
});

describe("versionOfWords and wordsFromWords", () => {
  it("say what a version is of, and where its words are taken from (HSA-369)", () => {
    expect(versionOfWords("WORDS")).toBe("words");
    expect(versionOfWords("TUNE")).toBe("tune");
    expect(wordsFromWords("BOOK")).toBe("a book");
    expect(wordsFromWords("PERFORMANCES")).toBe("his performances");
    expect(wordsFromWords("")).toBeNull();
    expect(wordsFromWords(null)).toBeNull();
  });
});
