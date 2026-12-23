import { describe, expect, it } from "vitest";
import { bandSection, bandGroup } from "./band-group";

describe("bandGroup", () => {

  it("puts a band that is not Hunter's in Guest Appearances, even with a known slug", () => {
    expect(bandGroup({ slug: "zero", isHunterBand: false })).toBe("guest-appearances");
    expect(bandGroup({ slug: "comfort", isHunterBand: false })).toBe("guest-appearances");
  });
});

describe("the band list's sections", () => {
  it("puts the four main bands first, and every early or ad hoc band together", () => {
    expect(bandSection({ slug: "robert-hunter", isHunterBand: true, first: 1961 })).toBe("main");
    expect(bandSection({ slug: "other-band", isHunterBand: true, first: 1986 })).toBe("other");
    expect(bandSection({ slug: "early-guest", isHunterBand: false, first: 1964 })).toBe("other");
    expect(bandSection({ slug: "later-guest", isHunterBand: false, first: 1968 })).toBe("sit-in");
    expect(bandSection({ slug: "undated-guest", isHunterBand: false, first: null })).toBe("sit-in");
  });
});
