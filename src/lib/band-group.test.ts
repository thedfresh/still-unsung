import { describe, expect, it } from "vitest";
import { bandGroup } from "./band-group";

describe("bandGroup", () => {

  it("puts a band that is not Hunter's in Guest Appearances, even with a known slug", () => {
    expect(bandGroup({ slug: "zero", isHunterBand: false })).toBe("guest-appearances");
    expect(bandGroup({ slug: "comfort", isHunterBand: false })).toBe("guest-appearances");
  });
});
