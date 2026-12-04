import { describe, expect, it } from "vitest";
import model from "@/lib/content-model.json";
import { aspectWords } from "@/lib/data/wording";
import { ASPECT_KINDS, aspectRefusal } from "./aspects";

const ASPECTS: string[] = model.enums.CitationAspect;

describe("citation aspects", () => {
  it("holds each show-editor aspect to its own kind of record, and refuses another kind", () => {
    const cases: Array<[aspect: string, right: string, wrong: string]> = [
      ["SHOW_HUNTER_PERFORMED", "SHOW", "LINEUP_ENTRY"],
      ["SET_TYPE", "SET", "SHOW"],
      ["SET_BAND", "SET", "SEGMENT"],
      ["SET_INCOMPLETE_REASON", "SET", "SHOW"],
      ["SEGMENT_JOIN", "SEGMENT", "SET"],
      ["SEGMENT_VOCALS", "SEGMENT", "VOCAL_ENTRY"],
      ["SEGMENT_DELIVERED_BY", "SEGMENT", "SHOW"],
    ];
    expect(Object.keys(ASPECT_KINDS).sort()).toEqual(cases.map(([aspect]) => aspect).sort());
    for (const [aspect, right, wrong] of cases) {
      expect(aspectRefusal(aspect, right)).toBeNull();
      expect(aspectRefusal(aspect, wrong)).toContain(`not a ${wrong.toLowerCase().replaceAll("_", " ")}`);
    }
  });

  it("lets the whole record and an older aspect cite any record", () => {
    expect(aspectRefusal(null, "SET")).toBeNull();
    expect(aspectRefusal("SHOW_BILLING", "BILL_ENTRY")).toBeNull();
  });

  it("lists only stored aspects, and has words for every stored aspect", () => {
    for (const aspect of Object.keys(ASPECT_KINDS)) expect(ASPECTS).toContain(aspect);
    // A missing entry falls back to the lower-cased value, which reads as code.
    for (const aspect of ASPECTS) expect(aspectWords(aspect)).not.toBe(aspect.toLowerCase().replaceAll("_", " "));
  });
});
