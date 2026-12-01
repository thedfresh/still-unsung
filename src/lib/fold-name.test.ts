import { describe, expect, it } from "vitest";
import { FOLD_FROM, FOLD_TO, foldName } from "./fold-name";

describe("foldName", () => {
  it("ignores case, accents, ampersands, punctuation and spaces", () => {
    expect(foldName("Café & Co.")).toBe("cafeco");
    expect(foldName("ST. Stephen")).toBe("ststephen");
    expect(foldName("Mühle — Ørsted")).toBe("muhleorsted");
  });

  it("gives a table with one target for each letter", () => {
    expect(FOLD_FROM.length).toBe(FOLD_TO.length);
    expect(FOLD_FROM.length).toBeGreaterThan(20);
    expect(FOLD_FROM).toContain("é");
    expect(FOLD_FROM).toContain("ø");
  });

  it("folds an empty or all-punctuation name to nothing", () => {
    expect(foldName("")).toBe("");
    expect(foldName("&!?")).toBe("");
  });
});
