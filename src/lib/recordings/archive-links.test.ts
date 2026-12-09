import { describe, expect, it } from "vitest";
import { ARCHIVE_LINK_SYSTEM, recordingLinkLabels } from "./archive-links";

describe("recordingLinkLabels", () => {
  it("names the archive item, marks its second item FLAC 24, and leaves other links as their system", () => {
    const links = [
      { system: ARCHIVE_LINK_SYSTEM, value: "xx1990-01-02.sbd.flac16" },
      { system: ARCHIVE_LINK_SYSTEM, value: "xx1990-01-02.sbd.flac24" },
      { system: "Invented Video", value: "abc" },
    ];
    expect(recordingLinkLabels(links)).toEqual(["xx1990-01-02.sbd.flac16", "FLAC 24", "Invented Video"]);
  });

  it("names a lone archive item, whatever its bit depth", () => {
    expect(recordingLinkLabels([{ system: ARCHIVE_LINK_SYSTEM, value: "xx1990-01-02.aud.flac24" }])).toEqual(["xx1990-01-02.aud.flac24"]);
  });
});
