import { describe, expect, it } from "vitest";
import { passageWords } from "@/lib/data/wording";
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
