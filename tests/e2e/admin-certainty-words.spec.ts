import { seedSignedInUser } from "../support/auth-fixtures";
import { seedBill } from "../support/certainty-bill-seed";
import { expect, test } from "../support/e2e";

// HSA-411: the admin keeps every certainty value, probable too. Invented data only. The public
// pages are in public-certainty-words.spec.ts.

test("the admin editor still shows probable", async ({ page, context, baseURL }) => {
  const admin = await seedSignedInUser("ADMIN");
  await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  const seeded = await seedBill();
  await page.goto(`/admin/shows/${seeded.showId}`);
  const certainty = page.getByRole("combobox", { name: `Certainty of ${seeded.acts.probable}` });
  await expect(certainty).toHaveValue("PROBABLE");
  await expect(certainty.getByRole("option", { name: "Probable" })).toBeAttached();
});
