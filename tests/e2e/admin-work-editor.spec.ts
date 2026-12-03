import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { seedShowForReview } from "../support/show-review-seed";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

test.describe("work editor", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("loads without violations, saves a change, and lists it with an Undo link", async ({ page }) => {
    const seeded = await seedShowForReview();
    const [work] = await query<{ id: number }>(`SELECT id FROM works WHERE title = $1`, [seeded.workTitle]);
    await page.goto(`/admin/works/${work.id}/edit`);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(seeded.workTitle);
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

    const pageText = page.getByRole("textbox", { name: /^Page text/ });
    await pageText.fill("A note for readers.");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("link", { name: /Undo/ }).first()).toBeVisible();
    await expect(pageText).toHaveValue("A note for readers.");
  });

  test("says when nothing changed", async ({ page }) => {
    const seeded = await seedShowForReview();
    const [work] = await query<{ id: number }>(`SELECT id FROM works WHERE title = $1`, [seeded.workTitle]);
    await page.goto(`/admin/works/${work.id}/edit`);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Nothing changed." })).toBeVisible();
  });
});
