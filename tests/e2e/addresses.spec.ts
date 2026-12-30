import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { query } from "../support/auth-fixtures";
import { seedPublicSongs } from "../support/public-song-seed";
import { addShow, entity, row, songWorkKind } from "../support/show-builder";

// The proxy answers old addresses, deleted records, placeholders and date ranges before any HTML.
test.describe("addresses", () => {
  test("an old address gives one 301, a deleted record 410, a placeholder 302", async ({ request }) => {
    const fixture = await seedPublicSongs();
    const tag = randomBytes(4).toString("hex");
    const [work] = await query<{ id: number }>(`SELECT id FROM works WHERE slug = $1`, [fixture.slugs.main]);
    const goneId = await entity("WORK");
    await row("works", ["id", "title", "slug", "workKindId"], [goneId, `Gone ${tag}`, `gone-${tag}`, await songWorkKind()]);
    await row("addresses", ["path", "entityId"], [`/song/old-${tag}`, work.id], false);
    await row("addresses", ["path", "entityId"], [`/song/gone-${tag}`, goneId], false);
    await query(`DELETE FROM works WHERE id = $1`, [goneId]);
    await query(`DELETE FROM entities WHERE id = $1`, [goneId]);

    const old = await request.get(`/song/old-${tag}`, { maxRedirects: 0 });
    expect(old.status()).toBe(301);
    expect(new URL(old.headers().location, "http://x").pathname).toBe(`/songs/${fixture.slugs.main}`);
    const gone = await request.get(`/song/gone-${tag}`, { maxRedirects: 0 });
    expect(gone.status()).toBe(410);
    // The 410 shows the removed page in the site frame, with the search box.
    const goneHtml = await gone.text();
    expect(goneHtml).toContain("This page was removed");
    expect(goneHtml).toContain('id="main"');
    expect((await request.get("/design", { maxRedirects: 0 })).status()).toBe(410);
    const missing = await request.get(`/songs/no-such-song-${tag}`, { maxRedirects: 0 });
    expect(missing.status()).toBe(404);
    expect(await missing.text()).toContain("Page not found");
    // Behind an https proxy (nginx sends X-Forwarded-Proto) the proxy's rewrites stay inside the
    // server: a 404 and a year page, not a 500.
    const https = { "x-forwarded-proto": "https" };
    expect((await request.get(`/songs/no-such-song-${tag}`, { headers: https, maxRedirects: 0 })).status()).toBe(404);
    expect((await request.get("/shows/1977", { headers: https, maxRedirects: 0 })).status()).toBe(200);
    // The old site's bare indexes and its numeric show address: one 301 each.
    // A number above 2999 is never a year, and the tag keeps it apart from other runs.
    const oldId = String(3_000_000 + parseInt(tag, 16));
    const showId = await addShow({ slug: `1977-02-03-${tag}`, year: 1977, month: 2, day: 3 });
    await query(`UPDATE shows SET "legacyId" = $1 WHERE id = $2`, [`events:${oldId}`, showId]);
    const indexes = { "/event": "/shows", "/song": "/songs", "/venue": "/places", "/band": "/bands", "/musician": "/bands", "/people": "/bands", "/beta": "/", "/hunter": "/guides/field-guide", [`/shows/${oldId}`]: `/shows/1977-02-03-${tag}` };
    for (const [path, to] of Object.entries(indexes)) {
      const index = await request.get(path, { maxRedirects: 0 });
      expect(index.status(), path).toBe(301);
      expect(new URL(index.headers().location, "http://x").pathname, path).toBe(to);
    }
    for (const path of ["/blog", "/published-works", "/guides/deep-dives", "/guides/researchers"]) {
      const placeholder = await request.get(path, { maxRedirects: 0 });
      expect(placeholder.status(), path).toBe(302);
      expect(new URL(placeholder.headers().location, "http://x").pathname).toBe("/");
    }
  });
});
