import { describe, expect, it } from "vitest";
import type { PublicCitationKind } from "@/lib/data/public/show-types";
import { sourceCredits, sourcesLine } from "./sources-line";

const kind = (fields: Partial<PublicCitationKind>): PublicCitationKind => ({
  sourceKind: null,
  recordingType: null,
  hasContributor: false,
  sourceTitle: null,
  contributor: null,
  ...fields,
});

describe("sourcesLine", () => {
  it("names each kind of evidence once, in the order the citations give them", () => {
    expect(
      sourcesLine([
        kind({ recordingType: "audience", hasContributor: true }),
        kind({ sourceKind: "poster" }),
        kind({ recordingType: "audience", hasContributor: true }),
        kind({ hasContributor: true }),
        kind({ sourceKind: "" }),
        kind({ recordingType: "" }),
      ]),
    ).toEqual(["audience recording, listened", "poster", "contributor's report", "source", "recording"]);
  });
});

describe("sourceCredits", () => {
  it("names each public source and credits each public contributor once, in citation order", () => {
    expect(
      sourceCredits([
        kind({ sourceKind: "poster", sourceTitle: "Test Poster" }),
        kind({ recordingType: "AUD", hasContributor: true, contributor: "Jane Doe" }),
        kind({ sourceKind: "", sourceTitle: "Test Poster", hasContributor: true, contributor: "Jane Doe" }),
        // A private contributor: the citation says it has one, with no name.
        kind({ hasContributor: true }),
      ]),
    ).toEqual(["Test Poster", "From Jane Doe"]);
  });

  it("is empty with no citation", () => {
    expect(sourceCredits([])).toEqual([]);
  });
});
