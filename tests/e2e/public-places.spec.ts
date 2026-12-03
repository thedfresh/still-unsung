import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "../support/e2e";
import { seedPublicPlaces } from "../support/public-place-seed";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function noSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

// Each test runs at phone, tablet and desktop widths (the projects in playwright.config.ts).
test.describe("public place pages", () => {

  test("the place pages have no WCAG 2.2 AA violations and no sideways scroll", async ({ page }) => {
    const fixture = await seedPublicPlaces();
    for (const slug of [fixture.slugs.hall, fixture.slugs.city]) {
      await page.goto(`/places/${slug}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
      await noSidewaysScroll(page);
    }
  });

  test("the place list has no WCAG 2.2 AA violations and no sideways scroll", async ({ page }) => {
    const fixture = await seedPublicPlaces();
    await page.goto(`/places?q=${fixture.tag}`);
    await expect(page.getByRole("link", { name: fixture.names.hallNew, exact: true })).toBeVisible();
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
    await noSidewaysScroll(page);
    await page.goto("/places");
    await expect(page.getByRole("heading", { level: 2, name: "Browse by place" })).toBeVisible();
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
    await noSidewaysScroll(page);
  });
});
