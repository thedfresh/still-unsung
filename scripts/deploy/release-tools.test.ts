import { describe, expect, it } from "vitest";
import { latestTag, nextReleaseName, releaseNotes } from "./release-tools.mjs";

describe("nextReleaseName", () => {
  it("names the first release of a day with the date only", () => {
    expect(nextReleaseName("2026-12-10", ["release-2026-12-09"])).toBe("release-2026-12-10");
  });

  it("adds .2, then .3, for later releases on the same day", () => {
    expect(nextReleaseName("2026-12-10", ["release-2026-12-10"])).toBe("release-2026-12-10.2");
    expect(nextReleaseName("2026-12-10", ["release-2026-12-10", "release-2026-12-10.2"])).toBe("release-2026-12-10.3");
  });

  it("refuses a bad date", () => {
    expect(() => nextReleaseName("tomorrow", [])).toThrow();
  });
});

describe("latestTag", () => {
  it("returns the newest release tag and ignores other tags", () => {
    const tags = ["v1", "release-2026-12-10.2", "release-2026-12-10", "release-2026-12-09"];
    expect(latestTag(tags)).toBe("release-2026-12-10.2");
  });

  it("orders .10 after .9", () => {
    expect(latestTag(["release-2026-12-10.9", "release-2026-12-10.10"])).toBe("release-2026-12-10.10");
  });

  it("returns null when there is no release tag", () => {
    expect(latestTag(["v1"])).toBeNull();
  });
});

describe("releaseNotes", () => {
  it("lists each pull request with its key", () => {
    const note = releaseNotes(["HSA-423: Back keeps the place (#287)", "HSA-424: Time the index (#286)"], "release-2026-12-01");
    expect(note).toContain("since release-2026-12-01");
    expect(note).toContain("- HSA-423: Back keeps the place (#287)");
    expect(note).toContain("- HSA-424: Time the index (#286)");
  });

  it("says so when nothing merged", () => {
    expect(releaseNotes([], "release-2026-12-01")).toContain("No pull requests merged since release-2026-12-01");
  });

  it("copes with a first release", () => {
    expect(releaseNotes(["HSA-1: First (#1)"], null)).toContain("First release; the last 100 merges shown");
  });
});
