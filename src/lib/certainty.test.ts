import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CERTAINTY, certaintyWord, isDoubt } from "./certainty";

describe("the certainty list", () => {
  it("holds one entry for each value of the schema's Certainty, in order", () => {
    const block = /enum Certainty \{([^}]*)\}/.exec(readFileSync("prisma/schema.prisma", "utf8"))?.[1] ?? "";
    const values = block
      .split("\n")
      .map((line) => line.replace(/\/\/.*$/, "").trim())
      .filter(Boolean);
    expect(CERTAINTY.map(([value]) => value)).toEqual(values);
  });

  it("words the last level as Not known", () => {
    expect(certaintyWord("UNKNOWN")).toBe("Not known");
    expect(CERTAINTY.map(([, word]) => word)).toEqual(["Confirmed", "Probable", "Possible", "Not known"]);
  });

  it("calls every level but Confirmed a doubt", () => {
    expect(isDoubt("CONFIRMED")).toBe(false);
    expect(["PROBABLE", "POSSIBLE", "UNKNOWN"].every(isDoubt)).toBe(true);
  });
});
