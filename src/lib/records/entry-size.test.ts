import { describe, expect, it } from "vitest";
import { entrySize } from "./entry-size";

describe("entrySize: the size rule of the Song and Place pages", () => {
  it.each([
    [0, "none"],
    [1, "one"],
    [2, "few"],
    [5, "few"],
    [6, "many"],
    [251, "many"],
  ] as const)("%i entries make a %s page", (entries, size) => {
    expect(entrySize(entries)).toBe(size);
  });
});
