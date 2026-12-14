import { expect, test } from "../support/e2e";
import { checkPage } from "../support/public-page";
import { seedPublicSongs } from "../support/public-song-seed";

// Each test runs at phone, tablet and desktop widths (the projects in playwright.config.ts).
// The tests for desktop only are in public-songs.desktop.spec.ts.
test.describe("public song pages", () => {

  test("the song page has no WCAG 2.2 AA violations and no sideways scroll", async ({ page }) => {
    const fixture = await seedPublicSongs();
    await page.goto(`/songs/${fixture.slugs.main}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await checkPage(page, `/songs/${fixture.slugs.main}`);
    // Every instance is in the list: the fragment and the soundcheck show with their kind word.
    await expect(page.getByRole("cell", { name: "fragment", exact: true })).toBeVisible();
    await expect(page.getByRole("cell", { name: "soundcheck", exact: true })).toBeVisible();
    await expect(page.getByRole("checkbox")).toHaveCount(0);
  });

  test("the four facts, the credits and the lyrics link sit under the title; the link says it opens another site", async ({ page }) => {
    const fixture = await seedPublicSongs();
    await page.goto(`/songs/${fixture.slugs.main}`);
    const header = page.locator("article > header");
    await expect(header.getByText(`Writer ${fixture.tag}`, { exact: true })).toBeVisible();
    const lyrics = header.getByRole("link", { name: `Lyrics and notes on Lyrics Site ${fixture.tag} (opens another site)` });
    await expect(lyrics).toHaveAttribute("href", `https://lyrics.example.test/main-${fixture.tag}`);
    for (const label of ["Documented performances", "First documented performance", "Last documented performance", "Longest gap"]) await expect(page.getByRole("term").filter({ hasText: label })).toBeVisible();
    // Shows of tests running in parallel can widen the gap, so check only the play that ends it.
    await expect(page.getByRole("definition").filter({ hasText: /\d+ shows? before 1978-04-01/ })).toBeVisible();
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
      ...fixture.showSlugs.flatMap((slug) => [`/shows/${slug}`, `/shows/${slug}?view=complete`, `/shows/${slug}?view=sources`]),
    ];
    for (const path of paths) {
      const response = await page.goto(path);
      if (!response?.ok()) continue; // a private show has no public page
      const text = await page.locator("body").innerText();
      expect(text, path).not.toMatch(forbidden);
    }
    await page.goto(`/songs/${fixture.slugs.main}`);
    await expect(page.locator("#play-summary")).toContainText("documented setlist");
  });
});
