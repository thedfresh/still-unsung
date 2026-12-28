import { describe, expect, it } from "vitest";
import { HEADER_RULES } from "./security-headers";

describe("the referrer policy of the admin (HSA-54)", () => {
  it("replaces the general one on every admin path, so a page opened from the admin never learns the path", () => {
    const policyAt = (source: string) => HEADER_RULES.filter((rule) => rule.source === source).flatMap((rule) => rule.headers.filter((h) => h.key === "Referrer-Policy").map((h) => h.value));
    expect(policyAt("/admin")).toEqual(["strict-origin"]);
    expect(policyAt("/admin/:path*")).toEqual(["strict-origin"]);
    // For one key, Next.js sends the value of the last rule that matches, so the general rule comes first.
    expect(HEADER_RULES[0].source).toBe("/:path*");
  });
});
