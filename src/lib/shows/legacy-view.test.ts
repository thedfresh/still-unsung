import { describe, expect, it } from "vitest";
import { legacyParts } from "./legacy-view";

describe("legacyParts", () => {
  it("labels each known part", () => {
    const parts = legacyParts({
      contributors: [{ name: "Test Contributor", description: "Gave the tape", privateNotes: "Remark" }, { name: "Other" }],
      rawData: "Alpha > Beta > Alpha",
      rawDataGdsets: "gd text",
      privateNotes: "Old note",
      billing: "Test Band with Test Opener",
      contributorLinesInPublicNotes: ["Test Contributor"],
      etreeShowId: "12345",
    });
    expect(parts?.map((p) => p.label)).toEqual([
      "Contributor credits",
      "Raw entry",
      "Raw entry from GDSets",
      "Old private notes",
      "Original billing text",
      "Contributor lines moved out of the public notes",
      "etree show ID",
    ]);
    expect(parts?.[0].lines).toEqual(["Test Contributor: Gave the tape · Remark", "Other"]);
    expect(parts?.[1].text).toBe("Alpha > Beta > Alpha");
  });

  it("shows a raw entry that holds JSON as formatted text", () => {
    expect(legacyParts({ rawData: { setlist: ["A"] } })?.[0].text).toContain('"setlist"');
  });

  it("gives null when there is nothing to show", () => {
    expect(legacyParts(null)).toBeNull();
    expect(legacyParts({})).toBeNull();
    expect(legacyParts({ rawData: "  ", contributors: [], other: "x" })).toBeNull();
    expect(legacyParts([1])).toBeNull();
  });
});
