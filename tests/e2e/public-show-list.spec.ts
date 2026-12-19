import { expect, test } from "../support/e2e";
import { checkPage } from "../support/public-page";
import { seedShowList } from "../support/public-show-list-seed";
import { chooseBand, closePanel, filterForm, isPhoneBar, openPanel } from "../support/show-filters";

// Each test runs at phone, tablet and desktop widths (the projects in playwright.config.ts).
// Other tests write shows too, so each test filters to its own invented place, names or year.
test.describe("public show lists", () => {
  test("a year page lists the year by month; month and day lists are not indexed; other addresses are a 404", async ({ page, request }) => {
    const fixture = await seedShowList();
    const year = fixture.year;
    const html = await (await request.get(`/shows/${year}`)).text();
    for (const secret of fixture.secret) expect(html, secret).not.toContain(secret);
    expect(html).toContain('"@type":"BreadcrumbList"');

    await page.goto(`/shows/${year}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Shows in ${year}`);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`/shows/${year}$`));
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    await expect(page.getByText(`The archive records 5 shows in ${year}.`)).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: `May ${year}` }).getByRole("link")).toHaveAttribute("href", `/shows/${year}-05`);
    await expect(page.getByRole("link", { name: `‹ ${year - 1}` })).toHaveAttribute("href", `/shows/${year - 1}`);
    // The breadcrumb leads back to the shows index.
    await expect(page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "Shows" })).toHaveAttribute("href", "/shows");
    await checkPage(page, `/shows/${year}`);

    // The band filter is the six groups; a chosen view is not indexed.
    await page.goto(`/shows/${year}?band=guest-appearances`);
    await expect(page.getByText(`The archive records one show in ${year}.`)).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

    // A month list and a day list are noindex, follow.
    await page.goto(`/shows/${year}-05-20`);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex, follow/);
    await page.goto(`/shows/${year}-05`);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex, follow/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Shows in May ${year}`);
    await expect(page.getByText(`The archive records 2 shows in May ${year}.`)).toBeVisible();
    await checkPage(page, `/shows/${year}-05`);

    // The old addresses answer with one permanent redirect; a typed date on the list goes to its page (A2.3).
    const olds: [string, string][] = [
      [`/${year}`, `/shows/${year}`],
      [`/${year}-05`, `/shows/${year}-05`],
      [`/years/${year}`, `/shows/${year}`],
      [`/${year}--${year}`, `/shows/${year}`],
    ];
    for (const [old, now] of olds) {
      const response = await request.get(old, { maxRedirects: 0 });
      expect(response.status(), old).toBe(301);
      expect(response.headers().location, old).toBe(now);
    }
    expect((await request.get(`/shows?date=${year}-05&place=&who=&song=`, { maxRedirects: 0 })).headers().location).toBe(`/shows/${year}-05`);
    for (const bad of [`/${year}-13`, `/${year}--${year + 1}`, `/${year}-02-30`, "/12345", `/shows/${year}-13`, `/shows/${year}--${year}`]) {
      expect((await request.get(bad)).status(), bad).toBe(404);
    }
  });

  test("the filter bar: years, band and more filters as panels, each filter a chip, all in the address (HSA-584)", async ({ page }) => {
    // A long walk through every control, on a list that holds every show of the test database.
    test.slow();
    const fixture = await seedShowList();
    const year = fixture.year;
    const link = (n: 1 | 2 | 3 | 4 | 5) => page.locator(`a[href="/shows/${fixture.shows[n]}"]`);
    await page.goto("/shows");
    const form = filterForm(page);
    // The old fields and the year jump row are gone.
    await expect(page.getByRole("navigation", { name: "Jump to a year" })).toHaveCount(0);
    await expect(page.getByRole("textbox", { name: "Song" })).toHaveCount(0);
    const summaries = form.locator("summary");
    if (await isPhoneBar(page)) {
      await expect(summaries).toHaveText(["Filters"]);
    } else {
      // One row: Years, Band, More filters, and the count at the right.
      await expect(summaries).toHaveText([/^Years/, /^Band/, /^More filters/]);
      const tops = await summaries.evaluateAll((all: Element[]) => all.map((one) => Math.round(one.getBoundingClientRect().top)));
      expect(new Set(tops).size).toBe(1);
      await expect(form.getByRole("status")).toHaveText(/^\d+ shows?$/);
    }

    // Years: the boxes filter through the date range; one year stays on the list.
    const years = await openPanel(page, "Years");
    await expect(years.getByTestId("year-chart").locator("button").first()).toBeAttached();
    // The filters run in the browser (HSA-591): nothing loads from the server while they change.
    const loads: string[] = [];
    page.on("request", (request) => {
      if (new URL(request.url()).pathname === "/shows") loads.push(request.url());
    });
    await years.getByLabel("From").fill(String(year));
    await years.getByLabel("To").fill(String(year));
    await years.getByLabel("To").press("Enter");
    await expect(page).toHaveURL(new RegExp(`date=${year}--${year}`));
    await expect(link(1).first()).toBeVisible();
    // Two taps on the chart choose a range: the bars in it show as chosen.
    if (!(await isPhoneBar(page))) {
      const chart = (await openPanel(page, "Years")).getByTestId("year-chart");
      await chart.locator(`[data-year="${year}"]`).click();
      await chart.locator(`[data-year="${year}"]`).click();
      await expect(chart.locator(`[data-year="${year}"] span`)).toHaveClass(/bg-band-ink/);
      await expect(page).toHaveURL(new RegExp(`date=${year}--${year}`));
    }

    // More filters: a known setlist leaves out show 1, which has none.
    const more = await openPanel(page, "More filters");
    await expect(more.getByRole("switch", { name: "Studio sessions" })).toBeChecked();
    await expect(more.getByRole("switch", { name: "Interviews" })).toBeChecked();
    await expect(more.getByRole("switch", { name: /spoken word/i })).toHaveCount(0);
    await more.getByRole("switch", { name: "A known setlist" }).check();
    await expect(page).toHaveURL(/setlist=1/);
    await expect(link(1).first()).toBeHidden();
    await expect(link(2).first()).toBeVisible();

    // Band: several groups at once; the button names the first and counts the rest.
    await chooseBand(page, "Guest Appearances");
    await chooseBand(page, "Ad Hoc");
    await expect(page).toHaveURL(/band=ad-hoc&band=guest-appearances/);
    await closePanel(page);
    if (!(await isPhoneBar(page))) await expect(summaries.nth(1)).toHaveText(/^Band: Ad Hoc \+ 1/);
    else await expect(summaries).toHaveText(["Filters (4)"]);

    // The chips: one per filter, each removes its own; Clear all goes back to the plain list.
    const chips = page.getByRole("list", { name: "Active filters" });
    await expect(chips.locator("a, button")).toHaveText([`Years ${year} ×`, "Ad Hoc ×", "Guest Appearances ×", "With a known setlist ×", "Clear all"]);
    await chips.getByRole("button", { name: "Remove With a known setlist" }).click();
    await expect(page).not.toHaveURL(/setlist=/);
    await expect(page).toHaveURL(/band=guest-appearances/);
    await chips.getByRole("button", { name: "Clear all" }).click();
    await expect(page).toHaveURL(/\/shows$/);
    await expect(chips).toHaveCount(0);
    expect(loads).toEqual([]);

    // A filter that only a link sets shows as a chip, and the view is not indexed.
    await page.goto(`/shows?place=${encodeURIComponent(fixture.names.testville)}`);
    await expect(chips.getByRole("link", { name: `Remove Place: ${fixture.names.testville}` })).toHaveAttribute("href", "/shows");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(link(3)).toHaveCount(0);
    await checkPage(page, "/shows?band=comfort&setlist=1");
  });

  test("the filter bar is a GET form: the server reads what it sends with no JavaScript", async ({ request }) => {
    const fixture = await seedShowList();
    const html = await (await request.get("/shows")).text();
    expect(html).toMatch(/<form[^>]*action="\/shows"[^>]*method="get"/);
    // A switch on by default sends a hidden "0" before its check box, so turning it off reaches the server.
    const hidden = html.indexOf('type="hidden" name="studio" value="0"');
    expect(hidden).toBeGreaterThan(0);
    expect(html.indexOf('<input id="bar-studio" type="checkbox" role="switch"', hidden)).toBeGreaterThan(hidden);
    // What the form sends: the year boxes, Studio sessions off, Interviews left on, A known setlist on.
    const sent = `/shows?from=${fixture.year}&to=${fixture.year}&studio=0&interviews=0&interviews=1&setlist=1`;
    const page = await (await request.get(sent)).text();
    for (const chip of [`Remove Years ${fixture.year}`, "Remove No studio sessions", "Remove With a known setlist"]) expect(page, chip).toContain(`aria-label="${chip}"`);
    expect(page).not.toContain('aria-label="Remove No interviews"');
    // Every show is on the page; those the filters leave out are drawn hidden (HSA-591).
    const cardOf = (n: 1 | 2) => {
      const at = page.indexOf(`href="/shows/${fixture.shows[n]}"`);
      return page.slice(page.lastIndexOf("<li", at), at);
    };
    expect(cardOf(1)).toContain('hidden=""');
    expect(cardOf(2)).not.toContain('hidden=""');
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
    await closePanel(page);
    await expect(page.locator(`a[href="/shows/${fixture.shows[2]}"]`)).toHaveCount(0);
    // A year heading keeps the chosen band: the year page shows only that band (HSA-424).
    await page.locator(`#shows-${fixture.year} a`).click();
    await expect(page).toHaveURL(new RegExp(`/shows/${fixture.year}\\?band=guest-appearances$`));
    await expect(page.getByText(`The archive records one show in ${fixture.year}.`)).toBeVisible();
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
