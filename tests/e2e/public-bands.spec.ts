import { expect, test } from "../support/e2e";
import { seedPublicBands } from "../support/public-band-seed";
import { checkPage, recordColumnWidth } from "../support/public-page";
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
    // A count of 1 reads in the singular, with the role: "Documented show, as a guest".
    for (const label of [/^Documented shows?\b/, /^Only documented appearance$/]) await expect(page.getByRole("term").filter({ hasText: label })).toBeVisible();
    const table = page.getByRole("table", { name: "Appearances" });
    const row = table.locator("tbody tr");
    await expect(row).toHaveCount(1);
    await expect(row.getByRole("link", { name: "1978-05-01" })).toHaveAttribute("href", `/shows/${fixture.showSlugs.guest}`);
    await expect(row.getByRole("cell", { name: /Guest.*possible/i })).toBeVisible();
    // The table has no setlists: the songs sung stay on the show pages (HSA-615).
    for (const song of [fixture.names.duet, fixture.names.reel]) await expect(row.getByRole("link", { name: song })).toHaveCount(0);
    // The table spans the page's column; the tinted header spans the window (HSA-663).
    const tableBox = (await table.boundingBox())!;
    expect(Math.abs(tableBox.width - (await recordColumnWidth(page)))).toBeLessThanOrEqual(2);
    expect((await page.locator("article > header").boundingBox())!.width).toBeGreaterThanOrEqual(1440 - 20);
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
    // The venue is the cell after the date, before the band (#498).
    const VENUE = 1;
    expect(await columnText(table, VENUE)).toEqual([`Zed Hall ${fixture.tag}`, `Alpha Hall ${fixture.tag}`]);
    await sortTableBy(page, table, "Venue", testInfo.project.name);
    await expect(page).toHaveURL(/sort=venue&dir=asc/);
    expect(await columnText(table, VENUE)).toEqual([`Alpha Hall ${fixture.tag}`, `Zed Hall ${fixture.tag}`]);
    await sortTableBy(page, table, "Venue", testInfo.project.name);
    await expect(page).toHaveURL(/sort=venue&dir=desc/);
    expect(await columnText(table, VENUE)).toEqual([`Zed Hall ${fixture.tag}`, `Alpha Hall ${fixture.tag}`]);
    await page.goto(`${path}?sort=venue`);
    await expect(table.locator("tbody tr")).toHaveCount(2);
    expect(await columnText(table, VENUE)).toEqual([`Alpha Hall ${fixture.tag}`, `Zed Hall ${fixture.tag}`]);
    await checkPage(page, `${path}?sort=venue`);
  });

  test("a band with a few shows has its members and its setlists, with no tabs and no key facts (HSA-675)", async ({ page }) => {
    const fixture = await seedPublicBands();
    await page.goto(`/bands/${fixture.slugs.bandA}`);
    await expect(page.getByRole("region", { name: "Members" }).getByRole("link", { name: fixture.names.jane, exact: true })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Views of the page" })).toHaveCount(0);
    await expect(page.locator("[data-key-facts]")).toHaveCount(0);
    // One row per show, each headed by its date, with its setlist.
    const year = page.getByRole("region", { name: /^1978/ });
    await expect(year.getByRole("heading", { level: 3 })).toHaveCount(2);
    await expect(page.getByRole("link", { name: fixture.names.song, exact: true })).toBeVisible();
    // A member with no dates shows the name alone.
    await expect(page.getByText("dates not known")).toHaveCount(0);
    await checkPage(page, `/bands/${fixture.slugs.bandA}`);
  });

  test("a band with many shows: the list of dates, its tabs and the full setlists (HSA-675)", async ({ page }) => {
    const fixture = await seedPublicBands({ many: true });
    const path = `/bands/${fixture.many.slug}`;
    await page.goto(path);
    const tabs = page.getByRole("navigation", { name: "Views of the page" });
    await expect(tabs.getByRole("link", { name: "Shows" })).toHaveAttribute("aria-current", "page");
    // The band has one setlist, so its label is in the singular.
    for (const label of ["Shows", "Setlist", "With a recording", "Years"]) await expect(page.getByRole("term").filter({ hasText: new RegExp(`^${label}$`) })).toBeVisible();
    // Every venue starts at the same point in its entry, also beside "Midnight" and "Afternoon".
    const entries = page.locator("li.date-entry");
    await expect(entries).toHaveCount(4);
    const offsets = await entries.evaluateAll((all) => all.map((one) => Math.round(one.querySelector("[data-place]")!.getBoundingClientRect().left - one.getBoundingClientRect().left)));
    expect(new Set(offsets).size).toBe(1);
    // A screen reader hears each date with its venue (the hidden words may add a space before the comma).
    await expect(page.getByRole("link", { name: new RegExp(`^1980-05-02 Midnight ?, Long Hall ${fixture.tag}$`) })).toBeVisible();
    // The dates tab has no filter bar (the site header's search stays).
    await expect(page.getByRole("search", { name: "Find shows" })).toHaveCount(0);
    await checkPage(page, path);

    await tabs.getByRole("link", { name: "Full setlists" }).click();
    await expect(page).toHaveURL(`${path}?view=setlists`);
    await expect(page.getByRole("navigation", { name: "Views of the page" }).getByRole("link", { name: "Full setlists" })).toHaveAttribute("aria-current", "page");
    const bar = page.getByRole("search", { name: "Find shows" });
    await expect(bar.getByRole("button", { name: "Band" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: fixture.many.song, exact: true })).toBeVisible();
    await bar.getByRole("button", { name: "Has a setlist" }).click();
    await expect(bar.getByRole("status")).toHaveText("1 of 7 shows");
    await checkPage(page, `${path}?view=setlists`);
  });

  test("a band's members are a block in three columns on a wide screen and two on a phone (HSA-675)", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "This test sets its own widths: 1280 px and 390 px.");
    const fixture = await seedPublicBands({ twoBands: true });
    const columnsAt = async (width: number) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/bands/${fixture.slugs.bandA}`);
      return page.getByRole("region", { name: "Members" }).getByRole("list").evaluate((list) => getComputedStyle(list).gridTemplateColumns.split(" ").length);
    };
    expect(await columnsAt(1280)).toBe(3);
    expect(await columnsAt(390)).toBe(2);
  });

  test("a band page has no sideways scroll at 768 px, on both tabs (HSA-675)", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "This test sets its own width: 768 px.");
    const fixture = await seedPublicBands({ many: true });
    await page.setViewportSize({ width: 768, height: 1000 });
    for (const path of [`/bands/${fixture.many.slug}`, `/bands/${fixture.many.slug}?view=setlists`]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), path).toBeLessThanOrEqual(0);
    }
  });

  test("the band list has the early and ad hoc bands and the sit-ins as cards, with counts", async ({ page, request }) => {
    const fixture = await seedPublicBands();
    const html = await (await request.get("/bands")).text();
    for (const secret of fixture.secret) expect(html, secret).not.toContain(secret);

    await page.goto("/bands");
    await expect(page.getByRole("heading", { level: 1, name: "Bands" })).toBeVisible();
    const own = page.getByRole("region", { name: "Early and ad hoc bands" });
    await expect(own.getByRole("link", { name: fixture.names.bandA, exact: true })).toHaveAttribute("href", `/bands/${fixture.slugs.bandA}`);
    const row = own.getByRole("listitem").filter({ hasText: fixture.names.bandA });
    await expect(row.getByRole("link", { name: /^4 shows/ })).toHaveAttribute("href", `/bands/${fixture.slugs.bandA}#shows-section`);
    const sitIn = page.getByRole("region", { name: "Guest appearances" });
    await expect(sitIn.getByRole("link", { name: fixture.names.bandB, exact: true })).toBeVisible();
    await checkPage(page, "/bands");
  });
});
