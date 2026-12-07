import { seedSignedInUser } from "../support/auth-fixtures";
import { expectCleanPage } from "../support/clean-page";
import { expect, test } from "../support/e2e";

// HSA-436: the settings pages sit in the admin frame, with a list of the settings beside them.
// Window of the iPad landscape. Invented data only.

const SIZES = [
  { label: "phone", width: 375, height: 812 },
  { label: "tablet", width: 768, height: 1024 },
];
test.use({ viewport: { width: 1180, height: 820 } });

const SETTINGS = [
  { name: "Users", path: "/admin/users" },
  { name: "Agent tokens", path: "/admin/tokens" },
  { name: "Import rules", path: "/admin/import-rules" },
  { name: "Save rules", path: "/admin/rules" },
  { name: "Design", path: "/admin/design" },
  { name: "Your account", path: "/admin/account" },
];

test.describe("settings in the frame", () => {
  test.beforeEach(async ({ context, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "The size is set by this test, not by the project.");
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("lists the settings beside each page, marks the current one, and passes axe", async ({ page }) => {
    for (const setting of SETTINGS) {
      await page.goto(setting.path);
      const list = page.getByRole("navigation", { name: "Settings", exact: true });
      for (const other of SETTINGS) await expect(list.getByRole("link", { name: other.name, exact: true })).toBeVisible();
      await expect(list.locator("[aria-current=page]")).toHaveText(setting.name);
      await expect(page.getByRole("navigation", { name: "Admin", exact: true }).getByRole("link", { name: /^Settings/ })).toHaveAttribute("aria-current", "page");
      await expectCleanPage(page);
    }
  });

  for (const size of SIZES) {
    test(`passes axe at ${size.label} width (${size.width}×${size.height})`, async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      for (const path of ["/admin/settings", ...SETTINGS.map((s) => s.path)]) {
        await page.goto(path);
        await expectCleanPage(page);
      }
    });
  }

  test("opens each setting from the list", async ({ page }) => {
    await page.goto("/admin/settings");
    const list = page.getByRole("navigation", { name: "Settings", exact: true });
    for (const setting of SETTINGS) {
      await list.getByRole("link", { name: setting.name, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`${setting.path}$`));
      await expect(page.getByRole("heading", { level: 1, name: setting.name })).toBeVisible();
    }
  });

  test("signs out from Your account", async ({ page }) => {
    await page.goto("/admin/account");
    await expect(page.getByRole("button", { name: "Add a passkey" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign out" })).toHaveCount(1);
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/admin\/sign-in/);
  });
});
