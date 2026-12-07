import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "../support/e2e";
import { seedSignedInUser } from "../support/auth-fixtures";
import { seedShowForReview } from "../support/show-review-seed";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function checkPage(page: Page) {
  expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

test.describe("admin look", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("every admin page has no violations and no sideways scroll", async ({ page }) => {
    const seeded = await seedShowForReview();
    const paths = [
      "/admin",
      "/admin/design",
      "/admin/lists",
      "/admin/lists/set-types",
      "/admin/shows",
      `/admin/shows/${seeded.showId}`,
      "/admin/works",
      "/admin/people",
      "/admin/bands",
      "/admin/places",
      "/admin/sources",
      "/admin/changes",
      "/admin/changes/pending",
      "/admin/users",
      "/admin/tokens",
      "/admin/import-rules",
      "/admin/rules",
      "/admin/account",
    ];
    for (const path of paths) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await checkPage(page);
    }
  });
});
