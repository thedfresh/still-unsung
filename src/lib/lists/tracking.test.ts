import { describe, expect, it } from "vitest";
import { isTrackingKey, withoutTracking } from "./tracking";

describe("tracking keys", () => {
  it("knows the utm_ keys and the single tracking keys, in any case", () => {
    for (const key of ["utm_source", "utm_medium", "UTM_Campaign", "fbclid", "gclid", "mc_cid", "mc_eid", "ref"]) expect(isTrackingKey(key), key).toBe(true);
    for (const key of ["band", "date", "rec", "setlist", "kind", "page", "referrer", "utm"]) expect(isTrackingKey(key), key).toBe(false);
  });

  it("drops them from a query and keeps the other keys in order", () => {
    const search = new URLSearchParams("utm_source=news&band=roadhog&fbclid=abc&band=solo&rec=1&ref=x");
    expect(withoutTracking(search).toString()).toBe("band=roadhog&band=solo&rec=1");
  });
});
