import { describe, expect, it } from "vitest";
import { lineupRole, quotedWords, recordingTypeName } from "./show-page";

describe("the Compact view's card words", () => {
  it("names a recording type in full for a screen reader, and words an unknown type plainly", () => {
    expect(recordingTypeName("AUD")).toBe("audience recording");
    expect(recordingTypeName("SBD")).toBe("soundboard recording");
    expect(recordingTypeName("Matrix")).toBe("matrix recording");
    expect(recordingTypeName("DAT")).toBe("DAT recording");
  });

  it("gives a lineup line its part: nothing for a sure member, the doubt in brackets", () => {
    expect(lineupRole("member", "CONFIRMED")).toBeNull();
    expect(lineupRole("guest", "POSSIBLE")).toBe("guest (possible)");
    expect(lineupRole("guest", "CONFIRMED")).toBe("guest");
    expect(lineupRole("member", "PROBABLE")).toBe("member (probable)");
    expect(lineupRole("absent", "CONFIRMED")).toBe("absent");
  });

  it("puts words as heard in curly quotes once", () => {
    expect(quotedWords("Hello there")).toBe("“Hello there”");
    expect(quotedWords(" “Hello there” ")).toBe("“Hello there”");
    expect(quotedWords('"Hello there"')).toBe("“Hello there”");
  });
});
