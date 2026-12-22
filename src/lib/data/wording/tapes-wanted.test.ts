import { describe, expect, it } from "vitest";
import { tapesCountWords, tapesSetlistWords, tapesToggleWords } from "./tapes-wanted";

// HSA-627: the words of the tapes page.

describe("the tapes page's words", () => {
  it("says the count line of each list, with one show or many", () => {
    expect(tapesCountWords("setlist", 114)).toEqual({ count: "114 shows", rest: "have a known setlist but no recording we know of." });
    expect(tapesCountWords("dated", 1)).toEqual({ count: "1 show", rest: "has a date but no recording we know of." });
  });

  it("names the other list and its count on the toggle", () => {
    expect(tapesToggleWords("dated", 407)).toBe("See all 407 shows without a recording");
    expect(tapesToggleWords("setlist", 1)).toBe("See only the 1 show with a known setlist");
  });

  it("gives the song count, or says that no setlist is known", () => {
    expect(tapesSetlistWords(true, 11)).toBe("11 songs");
    expect(tapesSetlistWords(true, 1)).toBe("1 song");
    expect(tapesSetlistWords(true, 0)).toBe("No songs");
    expect(tapesSetlistWords(false, 0)).toBe("No setlist known");
  });
});
