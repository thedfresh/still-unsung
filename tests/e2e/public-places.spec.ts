import { expect, test } from "../support/e2e";
import { checkPage } from "../support/public-page";
import { seedPublicPlaces } from "../support/public-place-seed";

// Each test runs at phone, tablet and desktop widths (the projects in playwright.config.ts).
test.describe("public place pages", () => {

  test("the place pages have no WCAG 2.2 AA violations and no sideways scroll", async ({ page }) => {
    const fixture = await seedPublicPlaces();
    for (const slug of [fixture.slugs.hall, fixture.slugs.city]) {
      await page.goto(`/places/${slug}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await checkPage(page, `/places/${slug}`);
    }
  });

  test("the place list has no WCAG 2.2 AA violations and no sideways scroll", async ({ page }) => {
    const fixture = await seedPublicPlaces();
    await page.goto(`/places?q=${fixture.tag}`);
    await expect(page.getByRole("link", { name: fixture.names.hallNew, exact: true })).toBeVisible();
    await checkPage(page, `/places?q=${fixture.tag}`);
    await page.goto("/places");
    await expect(page.getByRole("heading", { level: 2, name: "Browse by place" })).toBeVisible();
    await checkPage(page, "/places");
  });
});
