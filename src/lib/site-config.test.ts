import { describe, expect, it } from "vitest";
import { FOOTER_NAV, MAIN_NAV, NEWSLETTER_ACTION, contactEmail } from "@/lib/site-config";

describe("contactEmail", () => {
  it("reads a valid address from the setting", () => {
    expect(contactEmail({ CONTACT_EMAIL: " hello@example.org " })).toBe("hello@example.org");
  });
  it("is null when the setting is missing or not an address", () => {
    expect(contactEmail({})).toBeNull();
    expect(contactEmail({ CONTACT_EMAIL: "not an address" })).toBeNull();
  });
});

describe("site links", () => {
  it("links no placeholder page", () => {
    for (const item of [...MAIN_NAV, ...FOOTER_NAV]) expect(item.href).not.toMatch(/^\/(hunter|blog|published-works|guides)/);
  });
  it("posts the newsletter form to Buttondown", () => {
    expect(NEWSLETTER_ACTION).toMatch(/^https:\/\/buttondown\.com\//);
  });
});
