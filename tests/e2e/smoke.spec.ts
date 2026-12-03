import { expect, test } from "@playwright/test";
import packageJson from "../../package.json";

test("health check reports ok", async ({ request }) => {
  const res = await request.get("/api/health");
  expect(res.status()).toBe(200);
  expect(await res.json()).toEqual({
    status: "ok",
    version: packageJson.version,
    checks: { database: "ok" },
  });
});

test("/robots.txt keeps crawlers out of the admin and the API, and every admin response says noindex", async ({ request }) => {
  const robots = await request.get("/robots.txt");
  expect(robots.status()).toBe(200);
  const text = await robots.text();
  expect(text).toContain("Disallow: /admin");
  expect(text).toContain("Disallow: /api/");
  expect(text).toMatch(/Sitemap: \S+\/sitemap\.xml/);
  // A signed-out admin page (a redirect to sign in), the sign-in page and an admin 404 all carry it.
  for (const path of ["/admin", "/admin/sign-in", "/admin/shows/999999999"]) {
    const res = await request.get(path, { maxRedirects: 0 });
    expect(res.headers()["x-robots-tag"], path).toBe("noindex");
  }
  expect((await request.get("/about")).headers()["x-robots-tag"]).toBeUndefined();
});

test("/rss.xml answers with a valid empty RSS feed", async ({ request }) => {
  const res = await request.get("/rss.xml");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("application/rss+xml");
  const xml = await res.text();
  expect(xml).toContain('<rss version="2.0"');
  expect(xml).toContain("<title>StillUnsung</title>");
  expect(xml).toContain("<description>The Robert Hunter Performance Archive</description>");
  expect(xml).not.toContain("<item>");
});
