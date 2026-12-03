import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "../support/e2e";
import { seedShowList } from "../support/public-show-list-seed";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function noSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}


// Each test runs at phone, tablet and desktop widths (the projects in playwright.config.ts).
// Other tests write shows too, so each test filters to its own invented place, names or year.
test.describe("public show list and period pages", () => {

  test("a year page lists the year by month; addresses that are not a period are a 404", async ({ page, request }) => {
    const fixture = await seedShowList();
    const year = fixture.year;
    const html = await (await request.get(`/${year}`)).text();
    for (const secret of fixture.secret) expect(html, secret).not.toContain(secret);
    expect(html).toContain('"@type":"BreadcrumbList"');

    await page.goto(`/${year}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Shows in ${year}`);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`/${year}$`));
    await expect(page.getByText(`The archive records 5 shows in ${year}.`)).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: `May ${year}` }).getByRole("link")).toHaveAttribute("href", `/${year}-05`);
    await expect(page.getByRole("link", { name: `‹ ${year - 1}` })).toHaveAttribute("href", `/${year - 1}`);
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
    await noSidewaysScroll(page);

    await page.goto(`/${year}-05`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Shows in May ${year}`);
    await expect(page.getByText(`The archive records 2 shows in May ${year}.`)).toBeVisible();
    await page.goto(`/${year}-03--${year}-05`);
    await expect(page.getByText(`The archive records 3 shows in March ${year} to May ${year}.`)).toBeVisible();
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
    await noSidewaysScroll(page);

    // One address per period, and a typed date on the list goes to its page (A2.3).
    expect((await request.get(`/years/${year}`, { maxRedirects: 0 })).headers().location).toBe(`/${year}`);
    expect((await request.get(`/${year}--${year}`, { maxRedirects: 0 })).headers().location).toBe(`/${year}`);
    expect((await request.get(`/shows?date=${year}-05&place=&who=&song=`, { maxRedirects: 0 })).headers().location).toBe(`/${year}-05`);
    for (const bad of [`/${year}-13`, `/${year}--${year - 1}`, `/${year}-02-30`, "/12345"]) {
      expect((await request.get(bad)).status(), bad).toBe(404);
    }
  });

  test("the plain list is indexed and in the sitemap with the year pages", async ({ page, request, baseURL }) => {
    const fixture = await seedShowList();
    await page.goto("/shows");
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    // The main menu has the list (on a phone the menu is closed, so the link is in the markup only).
    await expect(page.locator('header a[href="/shows"]').first()).toHaveText("Shows");
    const xml = await (await request.get("/sitemap.xml")).text();
    expect(xml).toContain(`<loc>${baseURL}/shows</loc>`);
    expect(xml).toContain(`<loc>${baseURL}/${fixture.year}</loc>`);
  });
});
