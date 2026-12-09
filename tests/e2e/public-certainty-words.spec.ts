import { seedBill } from "../support/certainty-bill-seed";
import { expect, test } from "../support/e2e";

// HSA-411: a public page flags only "possible" (and "not known"). A probable value reads as a
// firm one. The admin keeps every value (admin-certainty-words.spec.ts). Invented data only.

test.describe("certainty words on public pages (HSA-411)", () => {
  test("a probable bill entry shows no word and a possible one shows 'possible'", async ({ page }) => {
    const seeded = await seedBill();
    await page.goto(`/shows/${seeded.slug}`);
    const bill = page.getByText(`Bill: `).first();
    await expect(bill).toContainText(`${seeded.acts.probable} (co-bill)`);
    await expect(bill).toContainText(`${seeded.acts.possible} (co-bill, possible)`);
    await expect(page.getByText("probable", { exact: false })).toHaveCount(0);
  });
});
