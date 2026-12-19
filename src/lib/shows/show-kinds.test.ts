import { describe, expect, it } from "vitest";
import { isOfKind, isSpokenWord, kindPasses, kindsOfOldAddress, parseKinds, tidyKinds, type ShowKinds } from "./show-kinds";

const concert: ShowKinds = { studio: false, interviews: false, spoken: false };
const studio: ShowKinds = { ...concert, studio: true };
const interview: ShowKinds = { ...concert, interviews: true };
const reading: ShowKinds = { ...concert, spoken: true };
const studioReading: ShowKinds = { ...concert, studio: true, spoken: true };
const every = [concert, studio, interview, reading, studioReading];

describe("kinds of show (HSA-593)", () => {
  it("calls a show a concert only when it is of no other kind", () => {
    expect(every.map((show) => isOfKind(show, "concerts"))).toEqual([true, false, false, false, false]);
  });

  it("lists every show with no kind ticked", () => {
    expect(every.every((show) => kindPasses(show, []))).toBe(true);
  });

  it("lists a show of at least one ticked kind", () => {
    expect(every.map((show) => kindPasses(show, ["concerts"]))).toEqual([true, false, false, false, false]);
    expect(every.map((show) => kindPasses(show, ["spoken"]))).toEqual([false, false, false, true, true]);
    expect(every.map((show) => kindPasses(show, ["concerts", "interviews"]))).toEqual([true, false, true, false, false]);
    // A show of two kinds lists under either.
    expect(every.map((show) => kindPasses(show, ["studio"]))).toEqual([false, true, false, false, true]);
  });

  it("lists every show with all four ticked, and tidies that to no filter", () => {
    expect(every.every((show) => kindPasses(show, ["concerts", "studio", "interviews", "spoken"]))).toBe(true);
    expect(tidyKinds(["spoken", "concerts", "studio", "interviews"])).toEqual([]);
    expect(tidyKinds(["spoken", "concerts", "spoken"])).toEqual(["concerts", "spoken"]);
  });

  it("reads the address's kind values and drops unknown ones", () => {
    expect(parseKinds([" studio", "nope", "concerts"])).toEqual(["concerts", "studio"]);
  });

  it("reads the old Include, Leave out and Only address (HSA-592)", () => {
    expect(kindsOfOldAddress({})).toEqual([]);
    expect(kindsOfOldAddress({ interviews: "only" })).toEqual(["interviews"]);
    expect(kindsOfOldAddress({ studio: "out" })).toEqual(["concerts", "interviews", "spoken"]);
    expect(kindsOfOldAddress({ studio: "0", interviews: "out", spoken: "out" })).toEqual(["concerts"]);
    expect(kindsOfOldAddress({ studio: "out", spoken: "only" })).toEqual(["spoken"]);
  });

  it("calls a show spoken word only when every public set is a Reading set (item 195)", () => {
    expect([isSpokenWord(["Reading"]), isSpokenWord(["Reading", "Reading"]), isSpokenWord(["Reading", "Set 1"]), isSpokenWord([])]).toEqual([true, true, false, false]);
  });
});
