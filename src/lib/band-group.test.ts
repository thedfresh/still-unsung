import { describe, expect, it } from "vitest";
import { bandGroup } from "./band-group";

describe("bandGroup", () => {
  it("gives Hunter's four named bands their own group", () => {
    for (const slug of ["robert-hunter", "roadhog", "comfort", "dinosaurs"]) {
      expect(bandGroup({ slug, isHunterBand: true })).toBe(slug);
    }
  });

  it("puts any other Hunter band, and no band, in Ad Hoc", () => {
    expect(bandGroup({ slug: "the-mystery-band", isHunterBand: true })).toBe("ad-hoc");
    expect(bandGroup({ slug: null, isHunterBand: true })).toBe("ad-hoc");
    expect(bandGroup(null)).toBe("ad-hoc");
  });

  it("puts a band that is not Hunter's in Guest Appearances, even with a known slug", () => {
    expect(bandGroup({ slug: "zero", isHunterBand: false })).toBe("guest-appearances");
    expect(bandGroup({ slug: "comfort", isHunterBand: false })).toBe("guest-appearances");
  });
});
