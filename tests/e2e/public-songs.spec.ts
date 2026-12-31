import { query } from "../support/auth-fixtures";
import { expect, test } from "../support/e2e";
import { checkPage, expectCleanHere } from "../support/public-page";
import { seedPublicSongs } from "../support/public-song-seed";

// Each test runs at phone, tablet and desktop widths (the projects in playwright.config.ts).

// The seed's main song has four rows: a few, so its page shows their setlists, with no tabs (HSA-677).
test.describe("public song pages", () => {

  test("the song page has no WCAG 2.2 AA violations and no sideways scroll", async ({ page }) => {
    const fixture = await seedPublicSongs();
    await page.goto(`/songs/${fixture.slugs.main}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await checkPage(page, `/songs/${fixture.slugs.main}`);
    await expect(page.getByRole("checkbox")).toHaveCount(0);
  });

  test("a 41-character title wraps in the tinted header with no sideways scroll at 390, 768 and 1280 px, and axe passes (HSA-663)", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "This test sets its own widths.");
    const fixture = await seedPublicSongs();
    const title = "An Invented Song Title That Wraps Its Way";
    expect(title).toHaveLength(41);
    await query(`UPDATE works SET title = $1 WHERE slug = $2`, [title, fixture.slugs.never]);
    const path = `/songs/${fixture.slugs.never}`;
    for (const width of [390, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      const heading = page.locator("article > header").getByRole("heading", { level: 1, name: title });
      await expect(heading).toBeVisible();
      // The smaller size of a long title: it is never wider than the window.
      expect((await heading.boundingBox())!.width, `${width} px`).toBeLessThanOrEqual(width);
      await expectCleanHere(page, `${path} at ${width} px`);
    }
  });

  test("a song with four rows shows its setlists with the song marked, and no tabs (HSA-677)", async ({ page }) => {
    const fixture = await seedPublicSongs();
    const path = `/songs/${fixture.slugs.main}`;
    await page.goto(path);
    const section = page.locator("#performances-section");
    await expect(section).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Views of the page" })).toHaveCount(0);
    await expect(section.locator(".date-entry")).toHaveCount(0);
    // The song is marked in each setlist: its links there are bold.
    const marked = section.locator(`.card-set a[href="${path}"]`).first();
    await expect(marked).toBeVisible();
    expect(await marked.evaluate((a) => getComputedStyle(a).fontWeight)).toBe("600");
  });

  // With JavaScript off the streamed body stays in the HTML but hidden (see seo.spec.ts), so this test reads the document.
  test("with no JavaScript every show of the song is a link in the page (HSA-677)", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "One width is enough.");
    const fixture = await seedPublicSongs();
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto(`/songs/${fixture.slugs.main}`);
    // The streamed section may sit apart from its place, so the test finds the links in the whole document.
    expect(await page.locator('a[href^="/shows/"]').count()).toBeGreaterThanOrEqual(4);
    await context.close();
  });

  test("the credits, the song's facts and the lyrics button sit in the header; a song with four rows has no key facts (HSA-664)", async ({ page }) => {
    const fixture = await seedPublicSongs();
    await page.goto(`/songs/${fixture.slugs.main}`);
    const header = page.locator("article > header");
    await expect(header.getByText(`Writer ${fixture.tag}`, { exact: true })).toBeVisible();
    await expect(header.getByText(`Singer ${fixture.tag}`, { exact: true })).toBeVisible();
    const lyrics = header.getByRole("link", { name: `Lyrics and notes on Lyrics Site ${fixture.tag} (opens another site in a new window)` });
    await expect(lyrics).toHaveAttribute("href", `https://lyrics.example.test/main-${fixture.tag}`);
    // Two to five rows: the setlists, and no key facts.
    await expect(page.getByRole("term")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "About the song" })).toHaveCount(0);
  });

  test("the header and the body fit at 390, 768 and 1280 px: the lyrics button beside the title on a wide screen, under the credits on a phone (HSA-664)", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "This test sets its own widths.");
    const fixture = await seedPublicSongs();
    const path = `/songs/${fixture.slugs.main}`;
    for (const width of [390, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      const header = page.locator("article > header");
      const title = (await header.getByRole("heading", { level: 1 }).boundingBox())!;
      const lyrics = (await header.getByRole("link", { name: /^Lyrics and notes on / }).boundingBox())!;
      if (width === 1280) expect(lyrics.x, "beside the title").toBeGreaterThan(title.x + title.width);
      if (width === 390) expect(lyrics.y, "under the title").toBeGreaterThan(title.y + title.height);
      // Nothing but the cite line after the performances.
      const last = await page.locator("[data-record-body] > div > :last-child").getAttribute("id");
      expect(last, `${width} px`).toBe("performances-section");
      await expectCleanHere(page, `${path} at ${width} px`);
    }
  });

  test("the song list has no WCAG 2.2 AA violations and no sideways scroll", async ({ page }) => {
    const fixture = await seedPublicSongs();
    await page.goto(`/songs?q=${fixture.tag}`);
    await expect(page.getByRole("link", { name: fixture.titles.main, exact: true })).toBeVisible();
    await checkPage(page, `/songs?q=${fixture.tag}`);
  });

  test("no public page says last played, first played, times played, debut or performed at N shows (HSA-442)", async ({ page }) => {
    const fixture = await seedPublicSongs();
    // Plays are "documented": the hedged words stay, and the old words never come back.
    const forbidden = /last played|first played|most played|times played|\bdebut\b|performed at \d+|played at \d+/i;
    const paths = [
      "/",
      `/songs?q=${fixture.tag}`,
      `/songs/${fixture.slugs.main}`,
      `/songs/${fixture.slugs.never}`,
      ...fixture.showSlugs.flatMap((slug) => [`/shows/${slug}`, `/shows/${slug}?view=verbose`, `/shows/${slug}?view=sources`]),
    ];
    for (const path of paths) {
      const response = await page.goto(path);
      if (!response?.ok()) continue; // a private show has no public page
      const text = await page.locator("body").innerText();
      expect(text, path).not.toMatch(forbidden);
    }
  });
});
