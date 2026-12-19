import { describe, expect, it } from "vitest";
import { ALL_KINDS, allKindsIn, isSpokenWord, kindChipWords, kindPasses, parseKindChoice, type ShowKinds } from "./show-kinds";

const concert: ShowKinds = { studio: false, interviews: false, spoken: false };
const studio: ShowKinds = { ...concert, studio: true };
const interview: ShowKinds = { ...concert, interviews: true };
const reading: ShowKinds = { ...concert, spoken: true };
const studioReading: ShowKinds = { ...concert, studio: true, spoken: true };

describe("kind choices (HSA-592)", () => {
  it("reads the address, and the old switch's 0 as leave out", () => {
    expect(["out", "0", "only", "in", "1", undefined, "maybe"].map((text) => parseKindChoice(text))).toEqual(["out", "out", "only", "in", "in", "in", "in"]);
  });

  it("lists every show with every kind included", () => {
    expect([concert, studio, interview, reading].every((show) => kindPasses(show, ALL_KINDS))).toBe(true);
    expect(allKindsIn(ALL_KINDS)).toBe(true);
  });

  it("leaves a kind out and keeps the rest", () => {
    const choices = { ...ALL_KINDS, studio: "out" as const };
    expect([concert, studio, interview, reading].map((show) => kindPasses(show, choices))).toEqual([true, false, true, true]);
  });

  it("lists only one kind, and two kinds on Only list both", () => {
    expect([concert, studio, interview, reading].map((show) => kindPasses(show, { ...ALL_KINDS, interviews: "only" }))).toEqual([false, false, true, false]);
    expect([concert, studio, interview, reading].map((show) => kindPasses(show, { ...ALL_KINDS, interviews: "only", spoken: "only" }))).toEqual([false, false, true, true]);
  });

  it("lets Leave out win over Only for a show of both kinds", () => {
    const choices = { ...ALL_KINDS, studio: "out" as const, spoken: "only" as const };
    expect([reading, studioReading].map((show) => kindPasses(show, choices))).toEqual([true, false]);
  });

  it("calls a show spoken word only when every public set is a Reading set (item 195)", () => {
    expect([isSpokenWord(["Reading"]), isSpokenWord(["Reading", "Reading"]), isSpokenWord(["Reading", "Set 1"]), isSpokenWord([])]).toEqual([true, true, false, false]);
  });

  it("words each chip", () => {
    expect([kindChipWords("interviews", "only"), kindChipWords("studio", "out"), kindChipWords("spoken", "in")]).toEqual(["Only interviews", "No studio sessions", ""]);
  });
});
