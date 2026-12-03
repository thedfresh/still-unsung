import { describe, expect, it } from "vitest";
import { foldName } from "./fold-name";

describe("foldName", () => {
  it("ignores case, accents, ampersands, punctuation and spaces", () => {
    expect(foldName("Café & Co.")).toBe("cafeco");
    expect(foldName("ST. Stephen")).toBe("ststephen");
    expect(foldName("Mühle — Ørsted")).toBe("muhleorsted");
  });
});
