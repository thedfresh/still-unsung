import { describe, expect, it } from "vitest";
import { performanceTag } from "./plays";

// HSA-535: why the song's "Played at N shows" leaves a row of its performance list out.

describe("performanceTag", () => {
  it("leaves the row that brings its show into the count untagged, and says why for every other row", () => {
    expect(performanceTag({ counts: true, publicShow: true, extent: "COMPLETE" })).toBeNull();
    expect(performanceTag({ counts: false, publicShow: false, extent: "FRAGMENT" })).toBe("private");
    expect(performanceTag({ counts: false, publicShow: true, extent: "FRAGMENT" })).toBe("fragment");
    expect(performanceTag({ counts: false, publicShow: true, extent: "COMPLETE" })).toBe("not counted");
  });
});
