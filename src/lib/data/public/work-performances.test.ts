import { describe, expect, it } from "vitest";
import { bandStripeClass } from "@/lib/band-theme";
import { showBandOf } from "./work-performances";

// One show is one performance: the row's colour is the show's own band, never the set's.
describe("showBandOf", () => {
  const band = (isPublic: boolean) => ({ id: 1, name: "Invented Band", slug: "roadhog", isHunterBand: true, entity: { isPublic } });

  it("gives the show's band, which decides the row's colour", () => {
    const own = showBandOf(band(true));
    expect(own).toEqual({ slug: "roadhog", isHunterBand: true });
    expect(bandStripeClass(own)).toBe("band-roadhog band-stripe");
  });

  it("gives null for a missing or private band, so the row takes the Ad Hoc colour", () => {
    expect(showBandOf(undefined)).toBeNull();
    expect(showBandOf(band(false))).toBeNull();
    expect(bandStripeClass(showBandOf(undefined))).toBe("band-ad-hoc band-stripe");
  });
});
