import { describe, expect, it } from "vitest";
import { countPart, namesPart, pageTextSummary, summaryWords, typedYear, wordCount, yearSpanPart } from "@/lib/data/wording/record-groups";

describe("the summary of a closed group (HSA-517)", () => {
  it("joins the parts that say something, and says None when none does", () => {
    expect(summaryWords(["Invented Song", null, "", "Song"])).toBe("Invented Song · Song");
    expect(summaryWords([null, undefined, false, " "])).toBe("None");
  });

  it("counts with a label, and leaves out a count of none", () => {
    expect(countPart("Names", 2)).toBe("Names: 2");
    expect(countPart("Names", 0)).toBeNull();
  });

  it("names the first of a list, with … when more follow", () => {
    expect(namesPart("Members", ["Invented One", "Invented Two", "Invented Three"])).toBe("Members: Invented One, Invented Two …");
    expect(namesPart("Members", ["Invented One", " "])).toBe("Members: Invented One");
    expect(namesPart("Members", [])).toBeNull();
  });

  it("gives the span of the years a list holds", () => {
    expect(yearSpanPart([1978, null, 1977])).toBe("1977–1978");
    expect(yearSpanPart([1980])).toBe("1980");
    expect(yearSpanPart([null])).toBeNull();
    expect(typedYear(" 1977 ")).toBe(1977);
    expect(typedYear("about 1977")).toBeNull();
  });

  it("counts the words of the page text and says who sees the record", () => {
    expect(wordCount("  two  words ")).toBe(2);
    expect(wordCount("")).toBe(0);
    expect(pageTextSummary("one", true)).toBe("Page text: 1 word · public");
    expect(pageTextSummary("", false)).toBe("Page text: none · private");
  });
});
