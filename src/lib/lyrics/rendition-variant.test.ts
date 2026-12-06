import { describe, expect, it } from "vitest";
import { renditionVariantLoss } from "@/lib/data/wording/rendition-variant";
import { existingLosses, type ConvertSource } from "./rendition-variant";

const rendition = (over: Partial<ConvertSource["rendition"]> = {}): ConvertSource["rendition"] => ({
  id: 1,
  rev: 1,
  passageId: 10,
  change: "CHANGED",
  description: "",
  wording: "invented words",
  firstKnownFromId: null,
  firstKnownFromBandId: null,
  originId: null,
  originCertainty: "CONFIRMED",
  pageText: "",
  publicMark: true,
  time: null,
  ...over,
});

describe("existingLosses (HSA-374 review)", () => {
  it("loses nothing when the variant changes the passage the same way with the same words", () => {
    expect(existingLosses(rendition(), [{ passageId: 10, wording: "invented words", change: "CHANGED" }])).toEqual([]);
  });

  it("names how the passage changed when the variant changes it another way", () => {
    const lost = existingLosses(rendition({ change: "LEFT_OUT", wording: null }), [{ passageId: 10, wording: "invented words", change: "CHANGED" }]);
    expect(lost).toEqual([renditionVariantLoss.change]);
  });

  it("reads a rendition with no change as changed", () => {
    expect(existingLosses(rendition({ change: null }), [{ passageId: 10, wording: "invented words", change: "CHANGED" }])).toEqual([]);
  });

  it("names a private mark, not a public one", () => {
    expect(existingLosses(rendition({ publicMark: false }), [{ passageId: 10, wording: "invented words", change: "CHANGED" }])).toEqual(["its private mark"]);
  });
});
