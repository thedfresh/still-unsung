import { expect, test } from "../support/e2e";
import { checkPage } from "../support/public-page";
import { seedPublicShow } from "../support/public-show-seed";

test.describe("public show page", () => {

  test("the Show, Details and Sources views have no WCAG 2.2 AA violations and no sideways scroll", async ({ page }) => {
    const fixture = await seedPublicShow();
    for (const view of ["", "?view=details", "?view=sources"]) {
      await page.goto(`/shows/${fixture.slug}${view}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await checkPage(page, `/shows/${fixture.slug}${view}`);
    }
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
});
