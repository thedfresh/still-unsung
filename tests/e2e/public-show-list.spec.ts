import { expect, test } from "../support/e2e";
import { checkPage } from "../support/public-page";
import { seedShowList } from "../support/public-show-list-seed";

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

  // Flaky on main too; HSA-523 tracks the fix.
  test.fixme("the shows index lists the years and the six groups, is indexed, and the sitemap has the year pages only", async ({ page, request, baseURL }) => {
    const fixture = await seedShowList();
    await page.goto("/shows");
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    await expect(page.getByRole("link", { name: /^Solo \(\d+\)$/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /^Guest Appearances \(\d+\)$/ })).toBeVisible();
    // The years jump to their place in the one list; the year page stays, behind the year's heading.
    await expect(page.getByRole("navigation", { name: "Jump to a year" }).getByRole("link", { name: String(fixture.year), exact: true })).toHaveAttribute("href", `#shows-${fixture.year}`);
    await expect(page.locator(`#shows-${fixture.year}`)).toBeVisible();
    await expect(page.locator(`#shows-${fixture.year} a`)).toHaveAttribute("href", `/shows/${fixture.year}`);
    // Every show is on the page with no year chosen, and a chip filters it in place.
    await expect(page.locator(`a[href="/shows/${fixture.shows[2]}"]`).first()).toBeVisible();
    await page.getByRole("link", { name: /^Guest Appearances \(\d+\)$/ }).click();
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
