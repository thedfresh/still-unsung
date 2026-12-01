import { describe, expect, it } from "vitest";
import { sourcesLine } from "./sources-line";

describe("sourcesLine", () => {
  it("names each kind of evidence once, in the order the citations give them", () => {
    expect(
      sourcesLine([
        { sourceKind: null, recordingType: "audience", hasContributor: true },
        { sourceKind: "poster", recordingType: null, hasContributor: false },
        { sourceKind: null, recordingType: "audience", hasContributor: true },
        { sourceKind: null, recordingType: null, hasContributor: true },
        { sourceKind: "", recordingType: null, hasContributor: false },
        { sourceKind: null, recordingType: "", hasContributor: false },
      ]),
    ).toEqual(["audience recording, listened", "poster", "contributor's report", "source", "recording"]);
  });

  it("is empty when the show has no citation, so the page shows no line", () => {
    expect(sourcesLine([])).toEqual([]);
  });
});
