import { seedSignedInUser } from "../support/auth-fixtures";
import { seedBill } from "../support/certainty-bill-seed";
import { expect, test } from "../support/e2e";
import { openGroup } from "../support/record-editor-e2e";

// HSA-411: the admin keeps every certainty value, probable too. The word's choices are tested in
// `fact-line.test.tsx`; this one smoke test reads a stored value in the show editor. Invented data
// only. The public pages are in public-certainty-words.spec.ts.

test("the admin editor still shows probable", async ({ page, context, baseURL }) => {
  const admin = await seedSignedInUser("ADMIN");
  await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  const seeded = await seedBill();
  await page.goto(`/admin/shows/${seeded.showId}`);
  // The bill is a group inside "The show", above the setlist (HSA-503).
  await openGroup(page, "The show");
  await openGroup(page, "The bill");
  await expect(page.getByRole("button", { name: `Probable, how sure: ${seeded.acts.probable}` })).toHaveAttribute("data-how-sure", "PROBABLE");
});
