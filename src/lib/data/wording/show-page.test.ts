import { describe, expect, it } from "vitest";
import { performerRole, quotedWords, recordingTypeName } from "./show-page";

describe("the Compact view's card words", () => {
  it("names a recording type in full for a screen reader, and words an unknown type plainly", () => {
    expect(recordingTypeName("AUD")).toBe("audience recording");
    expect(recordingTypeName("SBD")).toBe("soundboard recording");
    expect(recordingTypeName("Matrix")).toBe("matrix recording");
    expect(recordingTypeName("DAT")).toBe("DAT recording");
  });

  it("gives a person's part in one wording: the doubt after a comma", () => {
    expect(performerRole("member", "CONFIRMED")).toBe("member");
    expect(performerRole("guest", "POSSIBLE")).toBe("guest, possible");
    expect(performerRole("guest", "CONFIRMED")).toBe("guest");
    expect(performerRole("member", "PROBABLE")).toBe("member, probable");
    expect(performerRole("absent", "CONFIRMED")).toBe("absent");
  });

  it("puts words as heard in curly quotes once", () => {
    expect(quotedWords("Hello there")).toBe("“Hello there”");
    expect(quotedWords(" “Hello there” ")).toBe("“Hello there”");
    expect(quotedWords('"Hello there"')).toBe("“Hello there”");
  });
});
