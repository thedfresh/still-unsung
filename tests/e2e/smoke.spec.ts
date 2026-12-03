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
