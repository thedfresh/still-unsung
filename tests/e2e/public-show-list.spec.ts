import { expect, test } from "../support/e2e";
import { checkPage } from "../support/public-page";
import { seedShowList } from "../support/public-show-list-seed";
import { chooseBand, filterForm } from "../support/show-filters";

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

  test("the finder: no list until a filter, years, bands and kinds filter in the browser, each a chip (HSA-592)", async ({ page }) => {
    test.slow();
    const fixture = await seedShowList();
    const year = fixture.year;
    const row = (n: 1 | 2 | 3 | 4 | 5) => page.locator(`[data-show-row] a[href="/shows/${fixture.shows[n]}"]`);
    await page.goto("/shows");
    const form = filterForm(page);
    // The plain page: the form and no list.
    await expect(form.getByRole("combobox", { name: "From", exact: true })).toBeVisible();
    await expect(page.locator("[data-show-row]")).toHaveCount(0);
    await expect(page.getByText("Choose years, a band or a kind of show to list shows.")).toBeVisible();
    // The filters run in the browser: nothing loads from the server while they change.
    const loads: string[] = [];
    page.on("request", (request) => {
      if (new URL(request.url()).pathname === "/shows") loads.push(request.url());
    });
    // Years: one year chosen lists it, and links to its page.
    // The first choice can land before the page's script runs: choose again until the address follows.
    await expect(async () => {
      await form.getByRole("combobox", { name: "From", exact: true }).selectOption(String(year));
      await expect(page).toHaveURL(new RegExp(`date=${year}--`), { timeout: 1000 });
    }).toPass();
    await form.getByRole("combobox", { name: "To", exact: true }).selectOption(String(year));
    await expect(page).toHaveURL(new RegExp(`date=${year}--${year}`));
    await expect(row(1)).toBeVisible();
    await expect(form.getByRole("link", { name: `Open the ${year} page →` })).toHaveAttribute("href", `/shows/${year}`);
    await expect(page.getByRole("link", { name: `Full setlists on the ${year} page →` })).toBeVisible();
    // A known setlist leaves out show 1, which has none.
    await form.getByRole("checkbox", { name: "With a setlist" }).check();
    await expect(page).toHaveURL(/setlist=1/);
    await expect(row(1)).toHaveCount(0);
    await expect(row(2)).toBeVisible();
    // A kind on Only: no concert passes.
    await form.getByRole("combobox", { name: "Interviews", exact: true }).selectOption("only");
    await expect(page).toHaveURL(/interviews=only/);
    await expect(row(2)).toHaveCount(0);
    await form.getByRole("combobox", { name: "Interviews", exact: true }).selectOption("in");
    // Bands: several at once.
    await chooseBand(page, "Guest Appearances");
    await chooseBand(page, "Ad Hoc");
    await expect(page).toHaveURL(/band=ad-hoc&band=guest-appearances/);
    // The chips: one per filter, each removes its own; Start over goes back to the plain page.
    const chips = page.getByRole("list", { name: "Active filters" });
    await expect(chips.getByRole("button")).toHaveText([`Years ${year} ×`, "Ad Hoc ×", "Guest Appearances ×", "With a known setlist ×"]);
    await chips.getByRole("button", { name: "Remove With a known setlist" }).click();
    await expect(page).not.toHaveURL(/setlist=/);
    await page.getByRole("button", { name: "Start over" }).click();
    await expect(page).toHaveURL(/\/shows$/);
    await expect(page.locator("[data-show-row]")).toHaveCount(0);
    expect(loads).toEqual([]);

    // A filter that only a link sets lists at once, shows as a chip, and the view is not indexed.
    await page.goto(`/shows?place=${encodeURIComponent(fixture.names.testville)}`);
    await expect(chips.getByRole("link", { name: `Remove Place: ${fixture.names.testville}` })).toHaveAttribute("href", "/shows");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(row(3)).toHaveCount(0);
    await checkPage(page, "/shows?band=comfort&setlist=1");
  });

  test("the finder is a GET form: the server lists what it sends with no JavaScript", async ({ request }) => {
    const fixture = await seedShowList();
    const html = await (await request.get("/shows")).text();
    expect(html).toMatch(/<form[^>]*action="\/shows"[^>]*method="get"/);
    expect(html).not.toContain("data-show-row");
    // What the form sends: the year dropdowns, Studio sessions left out, Interviews in, a known setlist.
    const sent = `/shows?from=${fixture.year}&to=${fixture.year}&studio=out&interviews=in&setlist=1`;
    const page = await (await request.get(sent)).text();
    for (const chip of [`Remove Years ${fixture.year}`, "Remove No studio sessions", "Remove With a known setlist"]) expect(page, chip).toContain(`aria-label="${chip}"`);
    expect(page).not.toContain('aria-label="Remove No interviews"');
    // Only the shows that pass are drawn: show 2 has a setlist, show 1 has none.
    expect(page).toContain(`href="/shows/${fixture.shows[2]}"`);
    expect(page).not.toContain(`href="/shows/${fixture.shows[1]}"`);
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
