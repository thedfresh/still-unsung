import { describe, expect, it } from "vitest";
import { passageWords, usedAtWords, versionOfWords, wordsFromWords, workKindLine } from "@/lib/data/wording";
import { everyPerformanceWords, passageSquaresWords, squaresSummaryWords, variantInUseHead, variantMoveLockWords, variantRecordName } from "@/lib/data/wording/passages";

describe("the words of a song's performance list (HSA-535)", () => {
  it("counts the rows in the heading, and says how many places were sung when the squares are too many", () => {
    expect(everyPerformanceWords(5)).toBe("Every performance · 5");
    expect(squaresSummaryWords(["sung", "notSung", "notHeard", "sung"])).toBe("2 of 4 sung");
  });

  it("reads the song's kind line from its credits: by the attributed names, else the credited ones", () => {
    expect(workKindLine("Song", [{ name: "Robert Hunter", kind: "AS_CREDITED" }], false)).toBe("Song · by Robert Hunter");
    const both = [{ name: "Invented Printer", kind: "AS_CREDITED" }, { name: "Robert Hunter", kind: "ATTRIBUTED" }, { name: "Robert Hunter", kind: "ATTRIBUTED" }];
    expect(workKindLine("Song", both, false)).toBe("Song · by Robert Hunter");
    expect(workKindLine("Song", [], false)).toBe("Song");
    expect(workKindLine("Song", [{ name: "Robert Hunter", kind: "ATTRIBUTED" }], true)).toBe("Song · traditional");
    expect(workKindLine(undefined, [], false)).toBe("Work");
    // HSA-541: a kind stored in lower case starts the line with a capital.
    expect(workKindLine("song", [{ name: "Robert Hunter", kind: "AS_CREDITED" }], false)).toBe("Song · by Robert Hunter");
  });
});

describe("passageSquaresWords (HSA-535)", () => {
  it("counts the squares in the switch's words, and says when there are none", () => {
    expect(passageSquaresWords(["sung", "notSung", "sung", "notHeard"])).toBe("2 sung, 1 not heard, 1 not sung");
    expect(passageSquaresWords(null)).toBe("no words version");
    expect(passageSquaresWords([])).toBe("the words version lists no passages");
  });
});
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

describe("a variant's lock and refused delete (HSA-371)", () => {
  it("counts the rows that tick it, and says nothing while none does", () => {
    expect(variantMoveLockWords(0)).toBeNull();
    expect(variantMoveLockWords(1)).toBe("It can move to another words version only while no row uses it. 1 row uses it.");
    expect(variantMoveLockWords(2)).toBe("It can move to another words version only while no row uses it. 2 rows use it.");
    expect(variantInUseHead(variantRecordName("Test change"), 1)).toBe('Variant "Test change" cannot be deleted. 1 row ticks it:');
    expect(variantInUseHead(variantRecordName("Test change"), 3)).toBe('Variant "Test change" cannot be deleted. 3 rows tick it:');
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
