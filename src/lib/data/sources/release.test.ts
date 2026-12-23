import { describe, expect, it } from "vitest";
import { isReleaseKind } from "./release";

describe("isReleaseKind", () => {
  it("takes an album, the release of a show and a compilation", () => {
    expect(["album", "show recording", "compilation"].map(isReleaseKind)).toEqual([true, true, true]);
  });

  it("takes no other kind, and no source without a kind", () => {
    expect(["tape list", "book", "", null, undefined].map(isReleaseKind)).toEqual([false, false, false, false, false]);
  });
});
