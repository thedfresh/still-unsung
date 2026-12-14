import { describe, expect, it } from "vitest";
import { passageState, wordsDocumentable, wordsDocumented, wordsProgress, type ProgressSegment } from "./rules";

// Items 190 and 191: the words-sung rules on invented segments.

const segment = (over: Partial<ProgressSegment> = {}): ProgressSegment => ({ plays: true, versionPassages: 3, portion: [], ...over });

describe("passageState (item 190)", () => {
  it("is sung, not heard or not sung, by the passages covered", () => {
    const row = segment({ portion: [{ passageId: 1, notHeard: false }, { passageId: 2, notHeard: true }] });
    expect(passageState(row, { passageId: 1 })).toBe("sung");
    expect(passageState(row, { passageId: 2 })).toBe("notHeard");
    expect(passageState(row, { passageId: 3 })).toBe("notSung");
  });

  it("is sung when any entry of a passage covered twice is heard", () => {
    const row = segment({ portion: [{ passageId: 1, notHeard: true }, { passageId: 1, notHeard: false }] });
    expect(passageState(row, { passageId: 1 })).toBe("sung");
  });
});

describe("words documented (item 191)", () => {
  it("counts only a play whose words version has passages", () => {
    expect(wordsDocumentable(segment())).toBe(true);
    expect(wordsDocumentable(segment({ plays: false }))).toBe(false);
    expect(wordsDocumentable(segment({ versionPassages: 0 }))).toBe(false);
  });

  it("is done once a passage is marked sung or not heard; no marks is not done", () => {
    expect(wordsDocumented(segment())).toBe(false);
    expect(wordsDocumented(segment({ portion: [{ passageId: 1, notHeard: true }] }))).toBe(true);
    expect(wordsDocumented(segment({ plays: false, portion: [{ passageId: 1, notHeard: false }] }))).toBe(false);
  });

  it("gives N of M over a list, leaving out what is not documentable", () => {
    const marked = segment({ portion: [{ passageId: 1, notHeard: false }] });
    expect(wordsProgress([marked, segment(), segment({ plays: false }), segment({ versionPassages: 0, portion: [{ passageId: 1, notHeard: false }] })])).toEqual({ done: 1, of: 2 });
    expect(wordsProgress([])).toEqual({ done: 0, of: 0 });
  });
});
