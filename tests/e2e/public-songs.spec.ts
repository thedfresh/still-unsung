import { expect, test } from "../support/e2e";
import { checkPage } from "../support/public-page";
import { seedPublicSongs } from "../support/public-song-seed";

// Each test runs at phone, tablet and desktop widths (the projects in playwright.config.ts).
test.describe("public song pages", () => {

  test("the song page has no WCAG 2.2 AA violations and no sideways scroll", async ({ page }) => {
    const fixture = await seedPublicSongs();
    await page.goto(`/songs/${fixture.slugs.main}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await checkPage(page, `/songs/${fixture.slugs.main}`);
    // The checkbox is a link: the heard rows show, marked, and the page stays accessible.
    await page.getByRole("link", { name: /Include fragments, quotes, teases and soundchecks/ }).click();
    await expect(page).toHaveURL(/all=1/);
    await expect(page.getByText("(fragment)")).toBeVisible();
    await checkPage(page, new URL(page.url()).pathname + new URL(page.url()).search);
  });

  test("the song list has no WCAG 2.2 AA violations and no sideways scroll", async ({ page }) => {
    const fixture = await seedPublicSongs();
    await page.goto(`/songs?q=${fixture.tag}`);
    await expect(page.getByRole("link", { name: fixture.titles.main, exact: true })).toBeVisible();
    await checkPage(page, `/songs?q=${fixture.tag}`);
  });
});
