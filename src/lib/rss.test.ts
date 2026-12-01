import { describe, expect, it } from "vitest";
import { buildEmptyFeed, siteBase } from "@/lib/rss";

describe("buildEmptyFeed", () => {
  it("has the site's title, link and description and no items", () => {
    const xml = buildEmptyFeed("https://example.test");
    expect(xml).toContain("<title>StillUnsung</title>");
    expect(xml).toContain("<link>https://example.test/</link>");
    expect(xml).toContain("<description>The Robert Hunter Performance Archive</description>");
    expect(xml).not.toContain("<item>");
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
  });

  it("escapes the address", () => {
    expect(buildEmptyFeed("https://a.test/?x=1&y=<2>")).toContain("x=1&amp;y=&lt;2&gt;");
  });
});

describe("siteBase", () => {
  it("prefers AUTH_URL and drops a trailing slash", () => {
    expect(siteBase("http://localhost:3000/rss.xml", "https://site.test/")).toBe("https://site.test");
  });
  it("falls back to the request origin", () => {
    expect(siteBase("http://localhost:3000/rss.xml", undefined)).toBe("http://localhost:3000");
  });
});
