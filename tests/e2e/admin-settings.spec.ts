import { seedSignedInUser } from "../support/auth-fixtures";
import { expect, test } from "../support/e2e";

// HSA-436: the settings pages in the admin frame, with a list of the settings beside them. One smoke
// test (HSA-472), at the tablet project's size: each setting opens from the list, and Your account
// signs out. The list itself is in `settings-list.test.tsx`; the users page's confirm step is in
// `user-remove.test.tsx`. Invented data only.

const SETTINGS = [
  { name: "Users", path: "/admin/users" },
  { name: "Agent tokens", path: "/admin/tokens" },
  { name: "Broken links", path: "/admin/links" },
  { name: "Import rules", path: "/admin/import-rules" },
  { name: "Design", path: "/admin/design" },
  { name: "Your account", path: "/admin/account" },
];

test("opens each setting from the list, and signs out from Your account", async ({ page, context, baseURL }) => {
  const admin = await seedSignedInUser("ADMIN");
  await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  await page.goto("/admin/settings");
  // Each setting is a chip beside the "Settings" title (HSA-541): the open one is marked.
  const list = page.getByRole("navigation", { name: "Settings", exact: true });
  for (const setting of SETTINGS) {
    await list.getByRole("link", { name: setting.name, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${setting.path}$`));
    await expect(page.getByRole("heading", { level: 1, name: "Settings", exact: true })).toBeVisible();
    await expect(list.getByRole("link", { name: setting.name, exact: true })).toHaveAttribute("aria-current", "page");
  }

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/admin\/sign-in/);
});
