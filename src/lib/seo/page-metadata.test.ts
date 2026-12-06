import { describe, expect, it } from "vitest";
import { metadataFor } from "@/lib/seo/page-metadata";
import { SITE_NAME } from "@/lib/site-config";

describe("metadataFor", () => {
  it("builds the canonical link and the Open Graph card from the one origin", () => {
    const meta = metadataFor("https://example.test", { title: "Songs – Test", description: "Every song.", path: "/songs" });
    expect(meta.alternates?.canonical).toBe("https://example.test/songs");
    expect(meta.openGraph).toEqual({
      type: "website",
      siteName: SITE_NAME,
      locale: "en_US",
      url: "https://example.test/songs",
      title: "Songs – Test",
      description: "Every song.",
    });
    expect(meta.description).toBe("Every song.");
    expect(meta).not.toHaveProperty("robots");
  });

  it("says noindex, follow for a page that is not indexed", () => {
    const meta = metadataFor("https://example.test", { title: "May 1980", description: "Shows.", path: "/shows/1980-05", index: false });
    expect(meta.robots).toEqual({ index: false, follow: true });
  });
});
