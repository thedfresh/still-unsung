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
    await expect(page.getByRole("cell", { name: "fragment", exact: true })).toBeVisible();
    await checkPage(page, new URL(page.url()).pathname + new URL(page.url()).search);
  });

  test("the four facts, the credits and the lyrics link sit under the title; the link says it opens another site", async ({ page }) => {
    const fixture = await seedPublicSongs();
    await page.goto(`/songs/${fixture.slugs.main}`);
    const header = page.locator("article > header");
    await expect(header.getByText(`Writer ${fixture.tag}`, { exact: true })).toBeVisible();
    const lyrics = header.getByRole("link", { name: `Lyrics and notes on Lyrics Site ${fixture.tag} (opens another site)` });
    await expect(lyrics).toHaveAttribute("href", `https://lyrics.example.test/main-${fixture.tag}`);
    for (const label of ["Times played", "First played", "Last played", "Longest gap"]) await expect(page.getByRole("term").filter({ hasText: label })).toBeVisible();
    // Shows of tests running in parallel can widen the gap, so check only the play that ends it.
    await expect(page.getByRole("definition").filter({ hasText: /\d+ shows? before 1978-04-01/ })).toBeVisible();
  });

  test("the performance table is full width at 1440 px, and its rows are blocks at 390 px with no sideways scroll", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "This test sets its own widths: 1440 px and 390 px.");
    const fixture = await seedPublicSongs();
    const path = `/songs/${fixture.slugs.main}`;

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(path);
    const table = page.getByRole("table", { name: "Every time played" });
    await expect(table.getByRole("row")).toHaveCount(3);
    const tableBox = (await table.boundingBox())!;
    const headerBox = (await page.locator("article > header").boundingBox())!;
    // The table spans the whole column of the page, with no side column beside it.
    expect(Math.abs(tableBox.width - headerBox.width)).toBeLessThanOrEqual(2);
    expect(await table.locator("tbody tr").first().evaluate((row) => getComputedStyle(row).display)).toBe("table-row");
    await expect(table.getByRole("cell", { name: "Only documented performance" })).toHaveCount(0);
    await expect(table.getByRole("cell", { name: "Final documented performance" })).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    const rows = page.getByRole("table", { name: "Every time played" }).locator("tbody tr");
    await expect(rows).toHaveCount(2);
    expect(await rows.evaluateAll((all) => all.map((row) => getComputedStyle(row).display))).toEqual(["block", "block"]);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("the song list has no WCAG 2.2 AA violations and no sideways scroll", async ({ page }) => {
    const fixture = await seedPublicSongs();
    await page.goto(`/songs?q=${fixture.tag}`);
    await expect(page.getByRole("link", { name: fixture.titles.main, exact: true })).toBeVisible();
    await checkPage(page, `/songs?q=${fixture.tag}`);
  });
});
