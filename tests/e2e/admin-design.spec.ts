import { expect, test } from "../support/e2e";
import { seedSignedInUser } from "../support/auth-fixtures";
import { expectCleanPage } from "../support/clean-page";

// The design page of the admin. One smoke test (HSA-472): it opens and has no accessibility
// violation and no sideways scroll. What each part shows is in `design-gallery.test.tsx`.

test("the design page opens, with no violations and no sideways scroll", async ({ page, context, baseURL }) => {
  const admin = await seedSignedInUser("ADMIN");
  await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  await page.goto("/admin/design");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expectCleanPage(page);
});
