import { randomBytes } from "node:crypto";
import { HOME_DESCRIPTION } from "@/lib/site-config";
import { query } from "../support/auth-fixtures";
import { expect, test, type Page } from "../support/e2e";
import { seedShowList } from "../support/public-show-list-seed";
import { seedPublicShow } from "../support/public-show-seed";
import { seedPublicSongs } from "../support/public-song-seed";
import { entity, row } from "../support/show-builder";

// The SEO rules of the public pages (HSA-397): content in the server HTML, real status codes,
// structured data that matches the page, and the index rules. The checks read the HTML, not the
// layout, so they run at the desktop width only.
test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "The checks read the HTML, not the layout: one width is enough.");
});

/** Every JSON-LD block of the page, parsed. */
async function jsonLdOf(page: Page): Promise<Record<string, unknown>[]> {
  const texts = await page.locator('script[type="application/ld+json"]').allTextContents();
  return texts.map((text) => JSON.parse(text) as Record<string, unknown>);
}

/** The one block of a schema.org type. */
function blockOf(blocks: Record<string, unknown>[], type: string): Record<string, unknown> {
  const found = blocks.filter((block) => block["@type"] === type);
  expect(found, type).toHaveLength(1);
  return found[0];
}

test.describe("SEO", () => {
  // With Cache Components the page body streams after the shell, in parts that a script moves into
  // place. With JavaScript off those parts stay in the HTML but hidden, so the check reads the
  // document's text, not what is drawn.
  test("with JavaScript off, a show, a song and a year page carry their content, canonical link and JSON-LD in the HTML", async ({ browser }) => {
    const [show, songs, list] = await Promise.all([seedPublicShow(), seedPublicSongs(), seedShowList()]);
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    const pages = [
      { path: `/shows/${show.slug}`, heading: /November 14, 1980/, text: show.workTitles.alpha },
      { path: `/songs/${songs.slugs.main}`, heading: songs.titles.main, text: songs.titles.opener },
      // A date address is the show list (HSA-631): its title and its heading name the year (HSA-670).
      { path: `/shows/${list.year}`, heading: String(list.year), text: list.names.hall },
    ];
    for (const one of pages) {
      await page.goto(one.path);
      await expect(page.locator("h1"), one.path).toHaveText(one.heading);
      await expect(page.locator("body"), one.path).toContainText(one.text);
      await expect(page.locator('link[rel="canonical"]'), one.path).toHaveAttribute("href", new RegExp(`${one.path}$`));
      expect((await jsonLdOf(page)).length, one.path).toBeGreaterThan(0);
      // A plain request with no browser gets the same facts in the HTML.
      const html = await (await page.request.get(one.path)).text();
      expect(html, one.path).toContain(typeof one.heading === "string" ? one.heading : "November 14, 1980");
      expect(html, one.path).toContain("application/ld+json");
    }
    await context.close();
  });

  // HSA-670: on Next.js a list page's tinted header and title are in the shell, outside Suspense, so
  // with JavaScript off the reader sees the title, not only "Loading…". The key facts may stream.
  test("with JavaScript off, a list page draws its title in the shell", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    for (const [path, title] of [
      ["/shows?song=no-such-song", "Shows"],
      ["/songs", "Songs"],
      ["/places", "Places"],
    ]) {
      await page.goto(path);
      await expect(page.locator("h1"), path).toBeVisible();
      await expect(page.locator("h1"), path).toHaveText(title);
    }
    await context.close();
  });

  test("a missing record is a real 404, and a renamed slug answers one real 301 to the new address", async ({ request }) => {
    const songs = await seedPublicSongs();
    const tag = randomBytes(4).toString("hex");
    for (const path of [`/songs/no-such-song-${tag}`, `/people/no-such-person-${tag}`, `/shows/1980-11-14-no-such-show-${tag}`]) {
      expect((await request.get(path, { maxRedirects: 0 })).status(), path).toBe(404);
    }
    // A rename keeps the old path in the address table (`keepOldPath`); here it is written directly.
    const [work] = await query<{ id: number }>(`SELECT id FROM works WHERE slug = $1`, [songs.slugs.main]);
    await row("addresses", ["path", "entityId"], [`/songs/renamed-${tag}`, work.id], false);
    const old = await request.get(`/songs/renamed-${tag}`, { maxRedirects: 0 });
    expect(old.status()).toBe(301);
    const to = new URL(old.headers().location, "http://x").pathname;
    expect(to).toBe(`/songs/${songs.slugs.main}`);
    // One step: the new address answers 200, not another redirect.
    expect((await request.get(to, { maxRedirects: 0 })).status()).toBe(200);
  });

  test("the JSON-LD of a show and a song page matches what the page shows", async ({ page }) => {
    const [show, songs] = await Promise.all([seedPublicShow(), seedPublicSongs()]);

    await page.goto(`/shows/${show.slug}`);
    const blocks = await jsonLdOf(page);
    const event = blockOf(blocks, "MusicEvent");
    expect(event.startDate).toBe("1980-11-14");
    expect(new URL(event.url as string).pathname).toBe(`/shows/${show.slug}`);
    const placeName = show.visible.find((text) => text.startsWith("Test Radio "))!;
    expect(event.location).toMatchObject({ name: placeName });
    await expect(page.getByRole("heading", { level: 1 })).toContainText("November 14, 1980");
    await expect(page.getByText(placeName).first()).toBeVisible();
    // Each set's songs are on the page, and no private title is in the list.
    const lists = blocks.filter((block) => block["@type"] === "ItemList");
    expect(lists.length).toBeGreaterThan(0);
    const names = lists.flatMap((list) => (list.itemListElement as { item: { name: string } }[]).map((entry) => entry.item.name));
    expect(names).toContain(show.workTitles.alpha);
    for (const name of names) await expect(page.getByText(name, { exact: true }).first(), name).toBeVisible();
    for (const secret of show.secret) expect(JSON.stringify(blocks), secret).not.toContain(secret);
    // Each source the event cites is named on the page.
    for (const source of (event.citation as { name: string }[] | undefined) ?? []) await expect(page.getByText(source.name).first()).toBeVisible();
    // The breadcrumb's steps are the ones the page draws.
    const crumbs = (blockOf(blocks, "BreadcrumbList").itemListElement as { name: string }[]).map((step) => step.name);
    const trail = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(trail.getByRole("link", { name: "Shows", exact: true })).toHaveAttribute("href", "/shows");
    await expect(trail.getByRole("link", { name: "1980", exact: true })).toHaveAttribute("href", "/shows/1980");
    expect(crumbs).toEqual(["Shows", "1980", "1980-11-14"]);

    await page.goto(`/songs/${songs.slugs.main}`);
    const song = blockOf(await jsonLdOf(page), "MusicComposition");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(song.name as string);
    for (const creator of (song.creator as { name: string }[] | undefined) ?? []) await expect(page.getByText(creator.name).first()).toBeVisible();
  });

  test("no lyric text is in the page head or in any JSON-LD block, even when the wording is public", async ({ page }) => {
    const songs = await seedPublicSongs();
    // The seed's standard version gets an invented, public line of seven words.
    const lyric = `Invented line ${songs.tag} under a paper moon`;
    const [version] = await query<{ id: number }>(`SELECT "displayVersionId" AS id FROM works WHERE slug = $1`, [songs.slugs.main]);
    await query(`UPDATE versions SET "wordingPublic" = true WHERE id = $1`, [version.id]);
    await query(`UPDATE version_passages SET wording = $1 WHERE "versionId" = $2`, [lyric, version.id]);
    // The page reads the wording only for a passage of a segment, and only when the passage label is a code ("V1").
    const [passage] = await query<{ passageId: number }>(`SELECT "passageId" FROM version_passages WHERE "versionId" = $1`, [version.id]);
    await query(`UPDATE passages SET label = 'V1' WHERE id = $1`, [passage.passageId]);
    await row("portion_entries", ["id", "segmentId", "position", "passageId"], [await entity("PORTION_ENTRY"), songs.firstSegmentId, 1, passage.passageId]);

    // The Verbose view of the show is the one page that reads the wording: it must show the line in the body.
    await page.goto(`/shows/${songs.showSlugs[0]}?view=verbose`);
    await expect(page.locator("body")).toContainText(lyric);
    for (const path of [`/shows/${songs.showSlugs[0]}?view=verbose`, `/songs/${songs.slugs.main}`]) {
      await page.goto(path);
      await expect(page.locator("h1"), path).toBeVisible();
      expect(await page.locator("head").innerHTML(), path).not.toContain(lyric);
      expect(JSON.stringify(await jsonLdOf(page)), path).not.toContain(lyric);
    }
  });

  test("the song list's ItemList is on the plain list only, numbered from 1", async ({ page }) => {
    const songs = await seedPublicSongs();
    await page.goto("/songs");
    const positions = (blockOf(await jsonLdOf(page), "ItemList").itemListElement as { position: number }[]).map((entry) => entry.position);
    expect(positions).toEqual(positions.map((_, i) => i + 1));

    // A search is not indexed, so it carries no ItemList.
    await page.goto(`/songs?q=${encodeURIComponent(songs.titles.main)}`);
    await expect(page.getByRole("link", { name: songs.titles.main }).first()).toBeVisible();
    expect((await jsonLdOf(page)).filter((block) => block["@type"] === "ItemList")).toHaveLength(0);
  });

  test("a month list and the admin are not indexed; a show's Complete and Sources views point to the Show view; pages carry an Open Graph card", async ({ page, request }) => {
    const [list, show] = await Promise.all([seedShowList(), seedPublicShow()]);
    await page.goto(`/shows/${list.year}-05`);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, follow");
    for (const path of ["/admin", "/admin/sign-in", "/api/health"]) {
      expect((await request.get(path, { maxRedirects: 0 })).headers()["x-robots-tag"], path).toBe("noindex");
    }

    for (const view of ["complete", "sources"]) {
      await page.goto(`/shows/${show.slug}?view=${view}`);
      const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
      expect(new URL(canonical!).pathname + new URL(canonical!).search, view).toBe(`/shows/${show.slug}`);
      await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    }
    for (const path of ["/", "/songs", `/shows/${show.slug}`, `/shows/${list.year}`]) {
      await page.goto(path);
      const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
      await expect(page.locator('meta[property="og:url"]'), path).toHaveAttribute("content", canonical!);
      await expect(page.locator('meta[property="og:title"]'), path).toHaveAttribute("content", await page.title());
      await expect(page.locator('meta[name="description"]'), path).toHaveAttribute("content", /\S/);
    }
    await page.goto("/");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", HOME_DESCRIPTION);
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute("content", HOME_DESCRIPTION);
  });
});
