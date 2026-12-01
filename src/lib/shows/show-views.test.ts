import { describe, expect, it } from "vitest";
import { siteOrigin } from "@/lib/site-url";
import { isRetiredView, showViewHref, showViewOf } from "./show-views";

describe("show page views", () => {
  it("makes the plain address the Show view, and the other two query addresses", () => {
    expect(showViewHref("1980-02-04-lupos", "show")).toBe("/shows/1980-02-04-lupos");
    expect(showViewHref("1980-02-04-lupos", "details")).toBe("/shows/1980-02-04-lupos?view=details");
    expect(showViewHref("1980-02-04-lupos", "sources")).toBe("/shows/1980-02-04-lupos?view=sources");
  });

  it("reads any unknown view as the Show view", () => {
    expect(showViewOf(undefined)).toBe("show");
    expect(showViewOf("details")).toBe("details");
    expect(showViewOf("sources")).toBe("sources");
    expect(showViewOf("standard")).toBe("show");
    expect(showViewOf(["details", "x"])).toBe("show");
  });

  it("retires the old complete view", () => {
    expect(isRetiredView("complete")).toBe(true);
    expect(isRetiredView("details")).toBe(false);
    expect(isRetiredView(null)).toBe(false);
  });
});

describe("siteOrigin", () => {
  it("uses the configured address, never the request host, when it is set", () => {
    expect(siteOrigin({ host: "evil.test", proto: "https" }, "https://site.test/")).toBe("https://site.test");
  });

  it("falls back to the request host on a laptop", () => {
    expect(siteOrigin({ host: "localhost:3000", proto: null }, undefined)).toBe("http://localhost:3000");
    expect(siteOrigin({ host: "x.test", proto: "https" }, "")).toBe("https://x.test");
  });
});
