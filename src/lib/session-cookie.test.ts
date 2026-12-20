import { describe, expect, it } from "vitest";
import { hasSessionCookie } from "@/lib/session-cookie";

describe("hasSessionCookie", () => {
  it("finds either session cookie among others", () => {
    expect(hasSessionCookie("theme=dark; authjs.session-token=abc")).toBe(true);
    expect(hasSessionCookie("__Secure-authjs.session-token=abc")).toBe(true);
  });

  it("ignores no cookie, an empty value and a cookie that only holds the name in its value", () => {
    expect(hasSessionCookie(undefined)).toBe(false);
    expect(hasSessionCookie("")).toBe(false);
    expect(hasSessionCookie("authjs.session-token=")).toBe(false);
    expect(hasSessionCookie("note=authjs.session-token; authjs.csrf-token=x")).toBe(false);
  });
});
