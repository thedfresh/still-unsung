import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { metadataFor } from "@/lib/seo/page-metadata";
import { SHARE_IMAGE, SITE_NAME } from "@/lib/site-config";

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
      images: [{ url: "https://example.test/images/share-image.png", width: 1200, height: 630, alt: SHARE_IMAGE.alt }],
    });
    expect(meta.twitter).toMatchObject({ card: "summary_large_image", images: [{ url: "https://example.test/images/share-image.png", alt: SHARE_IMAGE.alt }] });
    expect(meta.description).toBe("Every song.");
    expect(meta).not.toHaveProperty("robots");
  });

  it("names the share image at its real size", () => {
    // A PNG holds its width and height in bytes 16 to 23.
    const png = readFileSync(join(process.cwd(), "public", SHARE_IMAGE.path));
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([SHARE_IMAGE.width, SHARE_IMAGE.height]);
  });

  it("says noindex, follow for a page that is not indexed", () => {
    const meta = metadataFor("https://example.test", { title: "May 1980", description: "Shows.", path: "/shows/1980-05", index: false });
    expect(meta.robots).toEqual({ index: false, follow: true });
  });
});
