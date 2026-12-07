import { describe, expect, it } from "vitest";
import { bandStripeClass, showBandTheme } from "@/lib/band-theme";

// One show is one performance: the row's colour is the show's own band, never the set's.
describe("showBandTheme", () => {
  const band = (isPublic: boolean) => ({ slug: "roadhog", isHunterBand: true, entity: { isPublic } });

  it("gives the show's band, which decides the row's colour", () => {
    const own = showBandTheme(band(true));
    expect(own).toEqual({ slug: "roadhog", isHunterBand: true });
    expect(bandStripeClass(own)).toBe("band-roadhog band-stripe");
  });

  it("gives null for a missing or private band, so the row takes the Ad Hoc colour", () => {
    expect(showBandTheme(undefined)).toBeNull();
    expect(showBandTheme(band(false))).toBeNull();
    expect(bandStripeClass(showBandTheme(undefined))).toBe("band-ad-hoc band-stripe");
  });
});
