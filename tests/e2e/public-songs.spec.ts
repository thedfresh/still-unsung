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
    // Every instance is in the list: the fragment and the soundcheck show with their kind word.
    await expect(page.getByRole("cell", { name: "fragment", exact: true })).toBeVisible();
    await expect(page.getByRole("cell", { name: "soundcheck", exact: true })).toBeVisible();
    await expect(page.getByRole("checkbox")).toHaveCount(0);
  });

  test("the Date, Band and Gap headings sort; a second click reverses; a row that does not count has no gap", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "The headings are hidden under 640 px; a line of links stands in for them.");
    const fixture = await seedPublicSongs();
    const path = `/songs/${fixture.slugs.main}`;
    await page.goto(path);
    const table = page.getByRole("table", { name: "Every documented performance" });
    const kinds =() => table.locator("tbody tr").evaluateAll((rows) => rows.map((row) => row.querySelector("td:nth-child(8)")?.textContent ?? ""));
    // Date order by default: the fragment sits between the two counted plays and has a dash in the Gap cell.
    const fragment = table.locator("tbody tr").filter({ hasText: "fragment" });
    await expect(fragment.locator("td").nth(6)).toHaveText("—");
    await expect(fragment).toHaveAttribute("data-muted", "true");
    expect((await kinds())[1]).toContain("fragment");
    await table.getByRole("columnheader", { name: "Date" }).getByRole("link").click();
    await expect(page).toHaveURL(/dir=desc/);
    await expect(table.getByRole("columnheader", { name: "Date" })).toHaveAttribute("aria-sort", "descending");
    expect((await kinds())[0]).toContain("soundcheck");
    await table.getByRole("columnheader", { name: "Gap" }).getByRole("link").click();
    await expect(page).toHaveURL(/sort=gap/);
    // The only counted play with a gap comes first; the rows with a dash follow.
    await expect(table.locator("tbody tr").first().locator("td").nth(6)).toHaveText(/^\d+$/);
    await checkPage(page, new URL(page.url()).pathname + new URL(page.url()).search);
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
    await expect(page.getByRole("definition").filter({ hasText: /\d+ shows? between \S+ and 1978-04-01/ })).toBeVisible();
  });

  test("the performance table is full width at 1440 px, and its rows are blocks at 390 px with no sideways scroll", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "This test sets its own widths: 1440 px and 390 px.");
    const fixture = await seedPublicSongs();
    const path = `/songs/${fixture.slugs.main}`;

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(path);
    const table = page.getByRole("table", { name: "Every documented performance" });
    await expect(table.getByRole("row")).toHaveCount(5);
    const tableBox = (await table.boundingBox())!;
    const headerBox = (await page.locator("article > header").boundingBox())!;
    // The table spans the whole column of the page, with no side column beside it.
    expect(Math.abs(tableBox.width - headerBox.width)).toBeLessThanOrEqual(2);
    expect(await table.locator("tbody tr").first().evaluate((row) => getComputedStyle(row).display)).toBe("table-row");
    await expect(table.getByRole("cell", { name: "Only documented performance" })).toHaveCount(0);
    await expect(table.getByRole("cell", { name: "Last documented performance" })).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    const rows = page.getByRole("table", { name: "Every documented performance" }).locator("tbody tr");
    await expect(rows).toHaveCount(4);
    expect(await rows.evaluateAll((all) => all.map((row) => getComputedStyle(row).display))).toEqual(["block", "block", "block", "block"]);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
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
