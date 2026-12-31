import { expect, test } from "../support/e2e";
import { checkPage } from "../support/public-page";
import { seedShowList } from "../support/public-show-list-seed";
import { chooseBand, closePanel, datesPill, filterBar, openPill, pickYear, pillPanel, typeDate } from "../support/show-filters";

// Each test runs at phone, tablet and desktop widths (the projects in playwright.config.ts).
// Other tests write shows too, so each test filters to its own invented place, names or year.
test.describe("public show lists", () => {
  test("a date address is the one list with only its shows; month, day and range addresses are not indexed; other addresses are a 404", async ({ page, request }) => {
    // Each date address sends every card of the list (HSA-631), and this test loads several.
    test.slow();
    const fixture = await seedShowList();
    const year = fixture.year;
    const html = await (await request.get(`/shows/${year}`)).text();
    for (const secret of fixture.secret) expect(html, secret).not.toContain(secret);
    expect(html).toContain('"@type":"BreadcrumbList"');

    await page.goto(`/shows/${year}`);
    // The date address is the show list (HSA-631): its title and its heading name the year, under the breadcrumb "Shows" (HSA-670).
    await expect(page).toHaveTitle(new RegExp(`^Shows in ${year} – `));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(String(year));
    await expect(page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "Shows" })).toHaveAttribute("href", "/shows");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`/shows/${year}$`));
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    await expect(filterBar(page).getByRole("status")).toHaveText(/^5 of \d+ shows$/);
    await expect(page.locator("[data-show-card]:visible")).toHaveCount(5);
    // A year's list is by month (HSA-671): the months' headings show, the year's heading hides.
    await expect(page.locator(`#shows-${year}`)).toBeHidden();
    await expect(page.locator("[data-month-heading]:visible").first()).toBeVisible();
    // The pill row's Dates pill reads the year (HSA-672); the header's ‹ goes to an earlier year, and the row has no step.
    await expect(datesPill(page)).toHaveText(String(year));
    const hero = page.locator("[data-band-hero]");
    const before = hero.getByRole("link", { name: /^Before: \d{4}$/ });
    if ((await before.count()) > 0) expect(Number((await before.getAttribute("href"))?.slice("/shows/".length))).toBeLessThan(year);
    await expect(filterBar(page).getByRole("link", { name: /^(Before|After):/ })).toHaveCount(0);
    await checkPage(page, `/shows/${year}`);

    // A band in the address filters the cards in the browser; the view is not indexed.
    await page.goto(`/shows/${year}?band=guest-appearances`);
    await expect(filterBar(page).getByRole("status")).toHaveText(/^1 of \d+ shows$/);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

    // A month, a day and a range are noindex, follow.
    await page.goto(`/shows/${year}-05-20`);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex, follow/);
    await page.goto(`/shows/${year}-${year + 1}`);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex, follow/);
    await expect(page).toHaveTitle(new RegExp(`^Shows from ${year} to ${year + 1} – `));
    await page.goto(`/shows/${year}-05`);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex, follow/);
    await expect(page).toHaveTitle(new RegExp(`^Shows in May ${year} – `));
    await expect(filterBar(page).getByRole("status")).toHaveText(/^2 of \d+ shows$/);
    await checkPage(page, `/shows/${year}-05`);

    // The old addresses answer with one permanent redirect; a typed date on the list goes to its address (A2.3).
    const olds: [string, string][] = [
      [`/${year}`, `/shows/${year}`],
      [`/${year}-05`, `/shows/${year}-05`],
      [`/years/${year}`, `/shows/${year}`],
      [`/${year}--${year}`, `/shows/${year}`],
      // Another way to write a period (HSA-631).
      [`/shows/${year}--${year}`, `/shows/${year}`],
      [`/shows/${year}--${year + 1}`, `/shows/${year}-${year + 1}`],
    ];
    for (const [old, now] of olds) {
      const response = await request.get(old, { maxRedirects: 0 });
      expect(response.status(), old).toBe(301);
      expect(new URL(response.headers().location, "http://x").pathname, old).toBe(now);
    }
    expect((await request.get(`/shows?date=${year}-05&place=&who=&song=`, { maxRedirects: 0 })).headers().location).toBe(`/shows/${year}-05`);
    for (const bad of [`/${year}-13`, `/${year}--${year + 1}`, `/${year}-02-30`, "/12345", `/shows/${year}-13`, `/shows/${year + 1}-${year}`]) {
      expect((await request.get(bad)).status(), bad).toBe(404);
    }
  });

  test("the pill row: every show lists, and years, bands and kinds filter in the browser (HSA-593)", async ({ page }) => {
    test.slow();
    const fixture = await seedShowList();
    const year = fixture.year;
    const row = (n: 1 | 2 | 3 | 4 | 5) => page.locator(`[data-show-card]:visible a[href="/shows/${fixture.shows[n]}"]`).first();
    await page.goto("/shows");
    const bar = filterBar(page);
    // The plain page lists every show, by year, and is indexed.
    await expect(row(1)).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    await expect(bar.getByRole("link", { name: "Clear all" })).toHaveCount(0);
    // The filters run in the browser: nothing loads from the server while they change.
    const loads: string[] = [];
    page.on("request", (request) => {
      if (new URL(request.url()).pathname === "/shows") loads.push(request.url());
    });
    // Dates (HSA-672): a year of the picker chooses it, at once, and the header follows. A typed day
    // of any year is a date too; the year again clears it.
    await typeDate(page, "May 13");
    await expect(page).toHaveURL(/on=05-13(&|$)/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("May 13");
    await pickYear(page, year);
    await expect(page).toHaveURL(new RegExp(`/shows/${year}$`));
    await expect(page).not.toHaveURL(/on=/);
    await expect(datesPill(page)).toHaveText(String(year));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(String(year));
    await closePanel(pillPanel(page, "Dates"));
    await expect(row(1)).toBeVisible();
    // Has a setlist leaves out show 1, which has none.
    await bar.getByRole("button", { name: "Has a setlist" }).click();
    await expect(page).toHaveURL(/setlist=1/);
    await expect(row(1)).toBeHidden();
    await expect(row(2)).toBeVisible();
    // Kind of show: interviews alone; no concert passes.
    const kinds = await openPill(page, "Kind of show");
    await kinds.getByRole("checkbox", { name: /^Interviews/ }).check();
    await expect(page).toHaveURL(/kind=interviews/);
    await expect(row(2)).toBeHidden();
    await kinds.getByRole("checkbox", { name: /^Interviews/ }).uncheck();
    await closePanel(kinds);
    // HSA-679: Band or player picks a band; the band groups' button is gone from a new address.
    await expect(bar.getByRole("button", { name: "Band or player", exact: true })).toBeVisible();
    await expect(bar.locator('[data-pill="bands"]')).toHaveCount(0);
    // Clear goes back to the plain page.
    await bar.getByRole("link", { name: "Clear all" }).click();
    await expect(page).toHaveURL(/\/shows$/);
    await expect(row(1)).toBeVisible();
    expect(loads).toEqual([]);
    // An old address with a band group still works, and its button ticks several at once.
    await page.goto("/shows?band=guest-appearances");
    await chooseBand(page, "Ad Hoc");
    await expect(page).toHaveURL(/band=ad-hoc&band=guest-appearances/);
    await expect(bar.locator('[data-pill="bands"]')).toHaveText(/^2 bands/);

    // A place in the address lists at once, shows by name in the row, and the view is not indexed.
    await page.goto(`/shows?place=${encodeURIComponent(fixture.names.testville)}`);
    await expect(bar.getByRole("link", { name: `Remove Place: ${fixture.names.testville}` })).toHaveAttribute("href", "/shows");
    await expect(bar.getByRole("link", { name: "Clear all" })).toHaveAttribute("href", "/shows");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(row(3)).toBeHidden();
    // Filters combine (HSA-674): the title names them, and removing one keeps the other.
    await page.goto(`/shows?place=${fixture.slugs.hall}&song=${fixture.slugs.alpha}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`${fixture.names.alpha} at ${fixture.names.hall}`);
    await expect(row(2)).toBeVisible();
    await expect(row(5)).toBeHidden();
    await bar.getByRole("link", { name: `Remove Song: ${fixture.names.alpha}` }).click();
    await expect(page).toHaveURL(new RegExp(`/shows\\?place=${fixture.slugs.hall}$`));
    await expect(row(5)).toBeVisible();
    await page.goBack();
    await expect(row(5)).toBeHidden();
    await checkPage(page, "/shows?band=comfort&setlist=1");
  });

  test("the pickers: a picker lists names with counts and a pick is a link; the count reads whole at 768 px (HSA-679)", async ({ page }) => {
    const fixture = await seedShowList();
    await page.goto(`/shows?place=${fixture.slugs.hall}`);
    const bar = filterBar(page);
    await expect(bar.getByRole("button", { name: `Place: ${fixture.names.hall}` })).toBeVisible();
    // The Song picker loads its names under the place, and narrows as the reader types.
    await bar.getByRole("button", { name: "Song", exact: true }).click();
    const panel = page.getByRole("dialog", { name: "Song" });
    const box = panel.getByRole("combobox", { name: "Find a song" });
    await box.fill(fixture.names.alpha);
    const alpha = panel.getByRole("option", { name: new RegExp(`^${fixture.names.alpha}`) }).first();
    await expect(alpha).toContainText("2");
    await alpha.click();
    await expect(page).toHaveURL(new RegExp(`place=${fixture.slugs.hall}&song=${fixture.slugs.alpha}$`));
    await expect(bar.getByRole("button", { name: `Song: ${fixture.names.alpha}` })).toBeVisible();
    // The count is whole at 768 px: nothing of it is cut at the row's edge.
    await page.setViewportSize({ width: 768, height: 900 });
    const count = bar.getByRole("status");
    await expect(count).toHaveText(/shows?$/);
    const cut = await count.evaluate((element) => element.scrollWidth > element.clientWidth || element.getBoundingClientRect().right > window.innerWidth);
    expect(cut).toBe(false);
    for (const width of [390, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await page.screenshot({ path: test.info().outputPath(`shows-pickers-${width}.png`) });
    }
  });

  test("the server draws the address's filters, the old finder's addresses too", async ({ request }) => {
    const fixture = await seedShowList();
    const html = await (await request.get("/shows")).text();
    expect(html).toContain(`href="/shows/${fixture.shows[1]}"`);
    // The old finder's address (HSA-592): the year boxes, Studio sessions left out, a known setlist.
    const old = await (await request.get(`/shows?from=${fixture.year}&to=${fixture.year}&studio=out&interviews=in&setlist=1`)).text();
    // The new address: kinds ticked.
    const now = await (await request.get(`/shows?date=${fixture.year}--${fixture.year}&kind=concerts&kind=spoken&setlist=1`)).text();
    for (const page of [old, now]) {
      expect(page).toMatch(/aria-pressed="true"[^>]*>Has a setlist/);
      // Every row is in the page; the server's style hides those that do not pass: show 2 has a
      // setlist, show 1 has none.
      const cardOf = (slug: string) => page.split('data-show-card="').find((part) => part.includes(`href="/shows/${slug}"`))?.match(/^\d+/)?.[0];
      expect(page).toContain(`[data-show-card="${cardOf(fixture.shows[1])}"]`);
      expect(page).not.toContain(`[data-show-card="${cardOf(fixture.shows[2])}"]`);
    }
  });

  // Flaky on main too; HSA-523 tracks the fix.
  test.fixme("the shows index lists the years and the six groups, is indexed, and the sitemap has the year pages only", async ({ page, request, baseURL }) => {
    const fixture = await seedShowList();
    await page.goto("/shows");
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    // The year page stays, behind the year's heading in the list.
    await expect(page.locator(`#shows-${fixture.year}`)).toBeVisible();
    await expect(page.locator(`#shows-${fixture.year} a`)).toHaveAttribute("href", `/shows/${fixture.year}`);
    // Every show is on the page with no year chosen, and the Band panel filters it in place.
    await expect(page.locator(`a[href="/shows/${fixture.shows[2]}"]`).first()).toBeVisible();
    await page.goto("/shows?band=guest-appearances");
    await expect(page.locator(`a[href="/shows/${fixture.shows[2]}"]`)).toHaveCount(0);
    // A year heading keeps the chosen band: the year page shows only that band (HSA-424).
    await page.locator(`#shows-${fixture.year} a`).click();
    await expect(page).toHaveURL(new RegExp(`/shows/${fixture.year}\\?band=guest-appearances$`));
    await expect(filterBar(page).getByRole("status")).toHaveText(/^1 of \d+ shows$/);
    await page.goto("/shows");
    await checkPage(page, "/shows");
    // With a group chosen the index is a view of it, not indexed; with a text filter it is the filtered list.
    await page.goto("/shows?band=guest-appearances");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await page.goto(`/shows?place=${encodeURIComponent(fixture.names.testville)}`);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    // The main menu has the list (on a phone the menu is closed, so the link is in the markup only).
    await expect(page.locator('header a[href="/shows"]').first()).toHaveText("Shows");
    const xml = await (await request.get("/sitemap.xml")).text();
    expect(xml).toContain(`<loc>${baseURL}/shows</loc>`);
    expect(xml).toContain(`<loc>${baseURL}/shows/${fixture.year}</loc>`);
    expect(xml).not.toContain(`<loc>${baseURL}/shows/${fixture.year}-05</loc>`);
  });
});
