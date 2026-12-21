import { expect, test } from "../support/e2e";
import { seedPublicBands } from "../support/public-band-seed";
import { checkPage } from "../support/public-page";
import { columnText, sortTableBy } from "../support/sort-table";

// Each test runs at phone, tablet and desktop widths (the projects in playwright.config.ts).
test.describe("public band and people pages", () => {

  test("the band and people pages have no WCAG 2.2 AA violations and no sideways scroll", async ({ page }) => {
    const fixture = await seedPublicBands();
    for (const path of [`/bands/${fixture.slugs.bandA}`, `/people/${fixture.slugs.jane}`, `/people/${fixture.slugs.gus}`]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await checkPage(page, path);
    }
  });

  test("the person page has fact tiles and an appearances table; its rows are blocks at 390 px with no sideways scroll", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "This test sets its own widths: 1440 px and 390 px.");
    const fixture = await seedPublicBands();
    const path = `/people/${fixture.slugs.gus}`;

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(path);
    await expect(page.locator("article > header").getByText(`flute ${fixture.tag}`)).toBeVisible();
    for (const label of ["Documented shows", "Only documented appearance"]) await expect(page.getByRole("term").filter({ hasText: label })).toBeVisible();
    const table = page.getByRole("table", { name: "Appearances" });
    const row = table.locator("tbody tr");
    await expect(row).toHaveCount(1);
    await expect(row.getByRole("link", { name: "1978-05-01" })).toHaveAttribute("href", `/shows/${fixture.showSlugs.guest}`);
    await expect(row.getByRole("cell", { name: /Guest.*possible/i })).toBeVisible();
    // The table has no setlists: the songs sung stay on the show pages (HSA-615).
    for (const song of [fixture.names.duet, fixture.names.reel]) await expect(row.getByRole("link", { name: song })).toHaveCount(0);
    const tableBox = (await table.boundingBox())!;
    const headerBox = (await page.locator("article > header").boundingBox())!;
    expect(Math.abs(tableBox.width - headerBox.width)).toBeLessThanOrEqual(2);
    await checkPage(page, path);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/people/${fixture.slugs.jane}`);
    const rows = page.getByRole("table", { name: "Appearances" }).locator("tbody tr");
    await expect(rows).toHaveCount(2);
    expect(await rows.evaluateAll((all) => all.map((one) => getComputedStyle(one).display))).toEqual(["block", "block"]);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("the person page's table sorts by place in the page, and the address keeps the sort (HSA-557)", async ({ page }, testInfo) => {
    const fixture = await seedPublicBands({ venues: true });
    const path = `/people/${fixture.slugs.jane}`;
    await page.goto(path);
    const table = page.getByRole("table", { name: "Appearances" });
    await expect(table.locator("tbody tr")).toHaveCount(2);
    // The table's own order is the date: the 1977 show at Zed Hall, then the 1978 show at Alpha Hall.
    expect(await columnText(table, 2)).toEqual([`Zed Hall ${fixture.tag}`, `Alpha Hall ${fixture.tag}`]);
    await sortTableBy(page, table, "Venue", testInfo.project.name);
    await expect(page).toHaveURL(/sort=venue&dir=asc/);
    expect(await columnText(table, 2)).toEqual([`Alpha Hall ${fixture.tag}`, `Zed Hall ${fixture.tag}`]);
    await sortTableBy(page, table, "Venue", testInfo.project.name);
    await expect(page).toHaveURL(/sort=venue&dir=desc/);
    expect(await columnText(table, 2)).toEqual([`Zed Hall ${fixture.tag}`, `Alpha Hall ${fixture.tag}`]);
    await page.goto(`${path}?sort=venue`);
    await expect(table.locator("tbody tr")).toHaveCount(2);
    expect(await columnText(table, 2)).toEqual([`Alpha Hall ${fixture.tag}`, `Zed Hall ${fixture.tag}`]);
    await checkPage(page, `${path}?sort=venue`);
  });

  test("a band page has its tiles, its members and its shows by year as cards", async ({ page }) => {
    const fixture = await seedPublicBands();
    await page.goto(`/bands/${fixture.slugs.bandA}`);
    await expect(page.getByText("1977–1979", { exact: true })).toBeVisible();
    await expect(page.getByRole("region", { name: "Members" }).getByRole("link", { name: fixture.names.jane, exact: true })).toBeVisible();
    const year = page.getByRole("region", { name: /^1978/ });
    await expect(year.getByRole("heading", { level: 2 })).toBeVisible();
    // One card per show, each headed by its date.
    await expect(year.getByRole("heading", { level: 3 })).toHaveCount(2);
    // A member with no dates shows the name alone; the page has no "Kind" fact.
    await expect(page.getByText("dates not known")).toHaveCount(0);
    await expect(page.getByRole("term").filter({ hasText: /^Kind$/ })).toHaveCount(0);
    await checkPage(page, `/bands/${fixture.slugs.bandA}`);
  });

  test("the band list has Hunter's own bands and the bands he sat in with, with counts", async ({ page, request }) => {
    const fixture = await seedPublicBands();
    const html = await (await request.get("/bands")).text();
    for (const secret of fixture.secret) expect(html, secret).not.toContain(secret);

    await page.goto("/bands");
    await expect(page.getByRole("heading", { level: 1, name: "Bands" })).toBeVisible();
    const own = page.getByRole("region", { name: "Hunter's own bands" });
    await expect(own.getByRole("link", { name: fixture.names.bandA, exact: true })).toHaveAttribute("href", `/bands/${fixture.slugs.bandA}`);
    const row = own.getByRole("listitem").filter({ hasText: fixture.names.bandA });
    await expect(row.getByRole("link", { name: /^4 shows/ })).toHaveAttribute("href", `/bands/${fixture.slugs.bandA}#shows-section`);
    const sitIn = page.getByRole("region", { name: "Bands he sat in with" });
    await expect(sitIn.getByRole("link", { name: fixture.names.bandB, exact: true })).toBeVisible();
    await checkPage(page, "/bands");
  });

  test("the people list searches and sorts in the address, and has no WCAG violations", async ({ page, request }) => {
    const fixture = await seedPublicBands();
    const html = await (await request.get(`/people?q=${fixture.tag}`)).text();
    for (const secret of fixture.secret) expect(html, secret).not.toContain(secret);

    await page.goto(`/people?q=${fixture.tag}&sort=shows`);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    const items = page.getByRole("main").getByRole("listitem");
    await expect(items.first()).toContainText(fixture.names.jane);
    await expect(items.first()).toContainText(`guitar ${fixture.tag}`);
    await expect(items.first().getByRole("link", { name: fixture.names.bandA, exact: true })).toHaveAttribute("href", `/bands/${fixture.slugs.bandA}`);
    await expect(items.first().getByRole("link", { name: /^2 shows/ })).toHaveAttribute("href", `/people/${fixture.slugs.jane}#shows-section`);
    await expect(page.getByRole("link", { name: fixture.names.tim, exact: true })).toHaveCount(0);
    await checkPage(page, `/people?q=${fixture.tag}&sort=shows`);

    // The list filters at once, and the search and the group become part of the address (HSA-406).
    await page.getByLabel("Show", { exact: true }).selectOption("all");
    await expect(page).toHaveURL(/who=all/);
    // Tim has no show and no credit, so even the "all" view leaves him out. With nothing of his own to show, he has no page either (HSA-633).
    await expect(page.getByRole("link", { name: fixture.names.jane, exact: true })).toHaveAttribute("href", `/people/${fixture.slugs.jane}`);
    await expect(page.getByRole("link", { name: fixture.names.tim, exact: true })).toHaveCount(0);
  });
});
