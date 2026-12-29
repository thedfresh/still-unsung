import { query } from "../support/auth-fixtures";
import { expect, test } from "../support/e2e";
import { checkPage, expectCleanHere, recordColumnWidth } from "../support/public-page";
import { seedPublicSongs } from "../support/public-song-seed";
import { columnText, sortTableBy } from "../support/sort-table";

// Each test runs at phone, tablet and desktop widths (the projects in playwright.config.ts).
test.describe("public song pages", () => {

  test("the song page has no WCAG 2.2 AA violations and no sideways scroll", async ({ page }) => {
    const fixture = await seedPublicSongs();
    await page.goto(`/songs/${fixture.slugs.main}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await checkPage(page, `/songs/${fixture.slugs.main}`);
    // Every instance is in the list: the fragment and the soundcheck show with their kind word.
    await expect(page.locator("[data-row-label]", { hasText: /^fragment$/ })).toBeVisible();
    await expect(page.locator("[data-row-label]", { hasText: /^soundcheck$/ })).toBeVisible();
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

  test("the headings sort in the page; a second click reverses; a row that does not count has no gap and stays muted", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "The phone and tablet widths sort by the next song, below.");
    const fixture = await seedPublicSongs();
    const path = `/songs/${fixture.slugs.main}`;
    await page.goto(path);
    const table = page.getByRole("table", { name: "Every documented performance" });
    // Date order by default: the fragment sits between the two counted plays and has a dash in the Gap cell.
    const fragment = table.locator("tbody tr").filter({ hasText: "fragment" });
    await expect(fragment.locator("td").nth(6)).toHaveText("—");
    await expect(fragment).toHaveAttribute("data-muted", "true");
    await expect(table.locator("tbody tr").nth(1).locator("[data-row-label]")).toHaveText("fragment");
    await sortTableBy(page, table, "Date", "desktop");
    await expect(page).toHaveURL(/dir=desc/);
    await expect(table.getByRole("columnheader", { name: "Date" })).toHaveAttribute("aria-sort", "descending");
    await expect(table.locator("tbody tr").first().locator("[data-row-label]")).toHaveText("soundcheck");
    await sortTableBy(page, table, "Gap", "desktop");
    await expect(page).toHaveURL(/sort=gap&dir=desc/);
    // The only counted play with a gap comes first; the rows with a dash follow, and the fragment stays muted.
    await expect(table.locator("tbody tr").first().locator("td").nth(6)).toHaveText(/^\d+$/);
    await expect(fragment).toHaveAttribute("data-muted", "true");
    await checkPage(page, new URL(page.url()).pathname + new URL(page.url()).search);
  });

  test("the table sorts by the next song with no request, keeps the sort in the address, and an old page address shows every row", async ({ page }, testInfo) => {
    const fixture = await seedPublicSongs();
    const path = `/songs/${fixture.slugs.main}`;
    await page.goto(`${path}?page=2`);
    const table = page.getByRole("table", { name: "Every documented performance" });
    await expect(table.locator("tbody tr")).toHaveCount(4);
    // A sort asks the server for nothing: no load of this page. (A link in view may still prefetch its own page.)
    const requests: string[] = [];
    page.on("request", (request) => {
      if (new URL(request.url()).pathname === path) requests.push(request.url());
    });
    await sortTableBy(page, table, "Next song", testInfo.project.name);
    await expect(page).toHaveURL(/sort=after&dir=asc/);
    // The closer follows the first play only; the opener follows two; the fragment has no next song and comes last.
    const next = await columnText(table, 5);
    expect(next[0]).toContain(fixture.titles.closer);
    expect(next.slice(1, 3).every((title) => title.includes(fixture.titles.opener))).toBe(true);
    expect(next[3]).toBe("—");
    await sortTableBy(page, table, "Next song", testInfo.project.name);
    await expect(page).toHaveURL(/sort=after&dir=desc/);
    expect((await columnText(table, 5))[0]).toContain(fixture.titles.opener);
    expect((await columnText(table, 5))[3]).toBe("—");
    expect(requests).toEqual([]);
    // A shared link opens at the same sort.
    await page.goto(`${path}?sort=after&dir=asc`);
    await expect(table.locator("tbody tr")).toHaveCount(4);
    expect((await columnText(table, 5))[0]).toContain(fixture.titles.closer);
  });

  // With JavaScript off the streamed body stays in the HTML but hidden (see seo.spec.ts), so this test reads the document.
  test("with no JavaScript the table is in the page, and a sort form stands in for the headings", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "One width is enough for the form.");
    const fixture = await seedPublicSongs();
    const path = `/songs/${fixture.slugs.main}`;
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto(path);
    const table = page.locator("#performances-section table");
    await expect(table.locator("tbody tr")).toHaveCount(4);
    // The form a reader sends: a sort select with every column, an order select, back to the section.
    const form = page.locator("#performances-section form");
    await expect(form).toHaveAttribute("action", `${path}#performances-section`);
    await expect(form.locator('select[name="sort"] option')).toHaveText(["Date", "Venue", "Band", "Set", "Previous song", "Next song", "Gap"]);
    await expect(form.locator('select[name="dir"] option')).toHaveCount(2);
    // What the form sends comes back as the page's sort: the form shows it chosen. (A shared link's order is checked above.)
    await page.goto(`${path}?sort=after&dir=desc`);
    await expect(table.locator("tbody tr")).toHaveCount(4);
    await expect(form.locator('select[name="sort"] option[selected]')).toHaveText("Next song");
    await expect(form.locator('select[name="dir"] option[selected]')).toHaveText("Descending");
    await context.close();
  });

  test("the four facts, the credits and the lyrics link sit under the title; the link says it opens another site", async ({ page }) => {
    const fixture = await seedPublicSongs();
    await page.goto(`/songs/${fixture.slugs.main}`);
    const header = page.locator("article > header");
    await expect(header.getByText(`Writer ${fixture.tag}`, { exact: true })).toBeVisible();
    const lyrics = header.getByRole("link", { name: `Lyrics and notes on Lyrics Site ${fixture.tag} (opens another site in a new window)` });
    await expect(lyrics).toHaveAttribute("href", `https://lyrics.example.test/main-${fixture.tag}`);
    for (const label of ["Documented performances", "First documented performance", "Last documented performance", "Longest gap"]) await expect(page.getByRole("term").filter({ hasText: label })).toBeVisible();
    // Shows of tests running in parallel can widen the gap, so check only the play that ends it.
    // The note says where the gap ends, in the small label under the figure (HSA-663).
    await expect(page.getByRole("term").filter({ hasText: /^Longest gap, between \S+ and 1978-04-01$/ })).toBeVisible();
    await expect(page.getByRole("definition").filter({ hasText: /^\d+ shows?$/ }).first()).toBeVisible();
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
    // The table spans the whole column of the page, with no side column beside it. The tinted header spans the window (HSA-663).
    expect(Math.abs(tableBox.width - (await recordColumnWidth(page)))).toBeLessThanOrEqual(2);
    expect(await table.locator("tbody tr").first().evaluate((row) => getComputedStyle(row).display)).toBe("table-row");
    await expect(table.getByRole("cell", { name: "Only documented performance" })).toHaveCount(0);
    // The table has no Notes column (HSA-658): the last play is named by its tile.
    await expect(page.getByText("Last documented performance").first()).toBeVisible();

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
      ...fixture.showSlugs.flatMap((slug) => [`/shows/${slug}`, `/shows/${slug}?view=verbose`, `/shows/${slug}?view=sources`]),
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
