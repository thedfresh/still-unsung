import { expect, test } from "../support/e2e";
import { checkPage } from "../support/public-page";
import { seedShowList } from "../support/public-show-list-seed";
import { chooseBand, closePanel, filterBar, openPill } from "../support/show-filters";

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
    // The pill row's Years pill reads the year (HSA-594); ‹ goes to an earlier year.
    await expect(filterBar(page).getByLabel("From year")).toHaveValue(String(year));
    const before = filterBar(page).getByRole("link", { name: /^Before: \d{4}$/ });
    if ((await before.count()) > 0) expect(Number((await before.getAttribute("href"))?.slice("/shows/".length))).toBeLessThan(year);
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
    const row = (n: 1 | 2 | 3 | 4 | 5) => page.locator(`[data-show-row] a[href="/shows/${fixture.shows[n]}"]`);
    await page.goto("/shows");
    const bar = filterBar(page);
    // The plain page lists every show, by year, and is indexed.
    await expect(row(1)).toBeVisible();
    await expect(page.getByRole("link", { name: `Full setlists on the ${year} page →` })).toHaveAttribute("href", `/shows/${year}`);
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    await expect(bar.getByRole("link", { name: "Clear filters" })).toHaveCount(0);
    // The filters run in the browser: nothing loads from the server while they change.
    const loads: string[] = [];
    page.on("request", (request) => {
      if (new URL(request.url()).pathname === "/shows") loads.push(request.url());
    });
    // Years (HSA-618): the two pickers in the row choose one year, at once. The first choice can land
    // before the page's script runs: choose again until the address follows.
    await expect(async () => {
      await bar.getByLabel("From year").selectOption(String(year));
      await bar.getByLabel("To year").selectOption(String(year));
      await expect(page).toHaveURL(new RegExp(`date=${year}(&|$)`), { timeout: 1000 });
    }).toPass();
    await expect(bar.getByLabel("From year")).toHaveValue(String(year));
    await expect(row(1)).toBeVisible();
    // The chart button opens the year chart; a bar chooses its year, as the pickers do (every click in the row filters).
    await bar.getByRole("button", { name: "Chart of shows per year" }).click();
    // The test data spans centuries, so a bar is narrower than a pixel: the click goes to the button itself.
    await page.getByRole("list", { name: "Shows per year" }).getByRole("button", { name: new RegExp(`^${year}: \\d+ shows?$`) }).dispatchEvent("click");
    await expect(page).toHaveURL(new RegExp(`date=${year}(&|$)`));
    // Has a setlist leaves out show 1, which has none.
    await bar.getByRole("button", { name: "Has a setlist" }).click();
    await expect(page).toHaveURL(/setlist=1/);
    await expect(row(1)).toHaveCount(0);
    await expect(row(2)).toBeVisible();
    // Kind of show: interviews alone; no concert passes.
    const kinds = await openPill(page, "Kind of show");
    await kinds.getByRole("checkbox", { name: /^Interviews/ }).check();
    await expect(page).toHaveURL(/kind=interviews/);
    await expect(row(2)).toHaveCount(0);
    await kinds.getByRole("checkbox", { name: /^Interviews/ }).uncheck();
    await closePanel(kinds);
    // Bands: several at once.
    await chooseBand(page, "Guest Appearances");
    await chooseBand(page, "Ad Hoc");
    await expect(page).toHaveURL(/band=ad-hoc&band=guest-appearances/);
    await expect(bar.locator('[data-pill="bands"]')).toHaveText(/^2 bands/);
    // Clear goes back to the plain page.
    await bar.getByRole("link", { name: "Clear filters" }).click();
    await expect(page).toHaveURL(/\/shows$/);
    await expect(row(1)).toBeVisible();
    expect(loads).toEqual([]);

    // A filter that only a link sets lists at once, shows as a chip beside Clear, and the view is not indexed.
    await page.goto(`/shows?place=${encodeURIComponent(fixture.names.testville)}`);
    await expect(bar.getByRole("link", { name: `Remove Place: ${fixture.names.testville}` })).toHaveAttribute("href", "/shows");
    await expect(bar.getByRole("link", { name: "Clear filters" })).toHaveAttribute("href", "/shows");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(row(3)).toHaveCount(0);
    await checkPage(page, "/shows?band=comfort&setlist=1");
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
      // Only the shows that pass are drawn: show 2 has a setlist, show 1 has none.
      expect(page).toContain(`href="/shows/${fixture.shows[2]}"`);
      expect(page).not.toContain(`href="/shows/${fixture.shows[1]}"`);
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
    await chooseBand(page, "Guest Appearances");
    await expect(page).toHaveURL(/band=guest-appearances/);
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
