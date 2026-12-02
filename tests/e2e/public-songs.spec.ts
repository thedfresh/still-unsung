import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "../support/e2e";
import { seedPublicSongs } from "../support/public-song-seed";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function noSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

// Each test runs at phone, tablet and desktop widths (the projects in playwright.config.ts).
test.describe("public song pages", () => {
  test("the song page shows its sections and leaks nothing private", async ({ page, request }) => {
    const fixture = await seedPublicSongs();
    const path = `/songs/${fixture.slugs.main}`;

    // The server HTML, with no JavaScript: everything public is there, nothing private is.
    const html = await (await request.get(path)).text();
    for (const text of fixture.visible) expect(html, text).toContain(text);
    for (const secret of fixture.secret) expect(html, secret).not.toContain(secret);
    expect(html).toContain('"@type":"MusicComposition"');
    expect(html).toContain('"@type":"BreadcrumbList"');

    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(fixture.titles.main);
    for (const name of ["Credits", "About the song", "Every time played", "Versions and variants", "Albums and other sources", "Written about", "Elsewhere", "Notes", "How to cite this page"]) {
      await expect(page.getByRole("heading", { level: 2, name, exact: true })).toBeVisible();
    }
    await expect(page.getByText(/The archive records it at 2 shows/)).toBeVisible();
    await expect(page.getByText(/counts are provisional/)).toBeVisible();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`${path}$`));
    // A performance opens the show at that song.
    const performances = page.getByRole("region", { name: "Every time played" });
    await expect(performances.getByRole("link", { name: /open the show at this song/ }).first()).toHaveAttribute(
      "href",
      `/shows/${fixture.showSlugs[0]}#segment-${fixture.firstSegmentId}`,
    );
    await expect(performances.getByRole("link", { name: fixture.titles.opener })).toHaveAttribute("href", `/songs/${fixture.slugs.opener}`);
  });

  test("the checkbox adds the fragments in the address; the debut sits above the list", async ({ page }) => {
    const fixture = await seedPublicSongs();
    const path = `/songs/${fixture.slugs.main}`;
    await page.goto(path);
    const performances = page.getByRole("region", { name: "Every time played" });
    await expect(performances.getByText(/^Debut: January 1, 1978/)).toBeVisible();
    // By default only the counted plays: the fragment show is not listed.
    await expect(performances.getByRole("listitem")).toHaveCount(2);
    await expect(performances.getByText(/Fragment or tease/)).toHaveCount(0);

    const box = performances.getByRole("checkbox", { name: "Include fragments, quotes and teases" });
    await expect(box).not.toBeChecked();
    await box.check();
    await performances.getByRole("button", { name: "Update the list" }).click();
    await expect(page).toHaveURL(new RegExp(`${path}\\?fragments=1`));
    await expect(performances.getByRole("checkbox", { name: "Include fragments, quotes and teases" })).toBeChecked();
    // The fragment show is in its place in date order, with no gap; the count stays the same.
    await expect(performances.getByRole("listitem")).toHaveCount(3);
    await expect(performances.getByRole("listitem").nth(1)).toContainText("Fragment or tease: not counted, no gap");
    await expect(page.getByText(/The archive records it at 2 shows/)).toBeVisible();
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
  });

  test("the song page has no WCAG 2.2 AA violations and no sideways scroll", async ({ page }) => {
    const fixture = await seedPublicSongs();
    await page.goto(`/songs/${fixture.slugs.main}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
    await noSidewaysScroll(page);
  });

  test("a suite lists its parts, and the parts link back", async ({ page }) => {
    const fixture = await seedPublicSongs();
    await page.goto(`/songs/${fixture.slugs.suite}`);
    const parts = page.getByRole("region", { name: "Parts of the suite" });
    await expect(parts.getByRole("link", { name: fixture.titles.main })).toHaveAttribute("href", `/songs/${fixture.slugs.main}`);
    await expect(parts.getByRole("link", { name: fixture.titles.part })).toBeVisible();
    await expect(parts.getByText(fixture.titles.sometimes)).toBeVisible();
  });

  test("an unknown or private song is a real 404", async ({ request }) => {
    const fixture = await seedPublicSongs();
    expect((await request.get("/songs/no-such-song-at-all")).status()).toBe(404);
    expect((await request.get(`/songs/private-${fixture.tag}`)).status()).toBe(404);
  });

  test("the song list searches, sorts and filters in the address, and marks the never-played", async ({ page, request }) => {
    const fixture = await seedPublicSongs();
    const html = await (await request.get(`/songs?q=${fixture.tag}`)).text();
    for (const secret of fixture.secret) expect(html, secret).not.toContain(secret);

    await page.goto(`/songs?q=${fixture.tag}&sort=plays`);
    await expect(page.getByRole("heading", { level: 1, name: "Songs" })).toBeVisible();
    const items = page.getByRole("main").getByRole("listitem");
    await expect(items.first()).toContainText(fixture.titles.opener);
    await expect(items.filter({ hasText: fixture.titles.never })).toContainText("Never played");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

    // The form is a plain GET form: the filter becomes part of the address.
    await page.getByLabel("Show", { exact: true }).selectOption("never");
    await page.getByRole("button", { name: "Show songs" }).click();
    await expect(page).toHaveURL(/played=never/);
    await expect(page.getByRole("link", { name: fixture.titles.main, exact: true })).toHaveCount(0);
    await expect(page.getByRole("link", { name: fixture.titles.never, exact: true })).toHaveAttribute("href", `/songs/${fixture.slugs.never}`);
  });

  test("the song list has no WCAG 2.2 AA violations and no sideways scroll", async ({ page }) => {
    const fixture = await seedPublicSongs();
    await page.goto(`/songs?q=${fixture.tag}`);
    await expect(page.getByRole("link", { name: fixture.titles.main, exact: true })).toBeVisible();
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
    await noSidewaysScroll(page);
  });

  test("the show page links its songs to their song pages; the sitemap lists them", async ({ page, request, baseURL }) => {
    const fixture = await seedPublicSongs();
    await page.goto(`/shows/${fixture.showSlugs[0]}`);
    const setlist = page.getByRole("region", { name: "Setlist" });
    await expect(setlist.getByRole("link", { name: fixture.titles.main }).first()).toHaveAttribute("href", `/songs/${fixture.slugs.main}`);
    // A song with no page stays plain text.
    await expect(setlist.getByText(fixture.titles.closer)).toBeVisible();
    await expect(setlist.getByRole("link", { name: fixture.titles.closer })).toHaveCount(0);

    const xml = await (await request.get("/sitemap.xml")).text();
    expect(xml).toContain(`<loc>${baseURL}/songs/${fixture.slugs.main}</loc>`);
    expect(xml).not.toContain(`private-${fixture.tag}`);
  });
});
