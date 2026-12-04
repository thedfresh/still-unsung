import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "../support/e2e";
import { seedPublicShow } from "../support/public-show-seed";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function noSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

test.describe("public show page", () => {

  test("has no WCAG 2.2 AA violations and no sideways scroll", async ({ page }) => {
    const fixture = await seedPublicShow();
    await page.goto(`/shows/${fixture.slug}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
    await noSidewaysScroll(page);
  });

  test("the Show view has no song numbers, and the Details view keeps them", async ({ page }) => {
    const fixture = await seedPublicShow();
    await page.goto(`/shows/${fixture.slug}`);
    const setlist = page.locator('section[aria-labelledby="setlist"]');
    await expect(setlist).toBeVisible();
    expect(await setlist.innerText()).not.toMatch(/\b\d+\.\s*\S/);
    await page.goto(`/shows/${fixture.slug}?view=details`);
    await expect(page.locator('section[aria-labelledby="setlist"]')).toContainText(/1\.\s*Alpha/);
  });

  test("the Details view has no WCAG 2.2 AA violations and no sideways scroll", async ({ page }) => {
    const fixture = await seedPublicShow();
    await page.goto(`/shows/${fixture.slug}?view=details`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
    await noSidewaysScroll(page);
  });

  test("the Sources view has no WCAG 2.2 AA violations and no sideways scroll", async ({ page }) => {
    const fixture = await seedPublicShow();
    await page.goto(`/shows/${fixture.slug}?view=sources`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
    await noSidewaysScroll(page);
  });
});
