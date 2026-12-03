import { describe, expect, it } from "vitest";
import { allowSignIn } from "./sign-in-policy";

describe("allowSignIn", () => {

  it("refuses a Google account whose email Google did not verify", () => {
    expect(allowSignIn({ provider: "google" }, { email_verified: false })).toBe(false);
    expect(allowSignIn({ provider: "google" }, {})).toBe(false);
    expect(allowSignIn({ provider: "google" }, null)).toBe(false);
  });
});
