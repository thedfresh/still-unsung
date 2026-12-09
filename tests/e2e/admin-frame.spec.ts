import { seedSignedInUser } from "../support/auth-fixtures";
import { expect, test } from "../support/e2e";

// HSA-434: the admin frame: the rail and the header. One smoke test (HSA-472), at the tablet
// project's size: the rail marks the current job on every page. The rail's badge and links are in
// `admin-rail.test.tsx` and `src/lib/admin-nav.test.ts`. Invented data only.

const PAGES: { path: string; job: string }[] = [
  { path: "/admin", job: "Home" },
  { path: "/admin/shows", job: "Shows" },
  { path: "/admin/catalogue", job: "Catalogue" },
  { path: "/admin/works", job: "Catalogue" },
  { path: "/admin/changes", job: "Changes" },
  { path: "/admin/changes/pending", job: "Changes" },
  { path: "/admin/settings", job: "Settings" },
  { path: "/admin/users", job: "Settings" },
];

test("the rail marks the current job on every admin page", async ({ page, context, baseURL }) => {
  const admin = await seedSignedInUser("ADMIN");
  await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  for (const { path, job } of PAGES) {
    await page.goto(path);
    const rail = page.getByRole("navigation", { name: "Admin", exact: true });
    await expect(rail).toBeVisible();
    // The current job is marked, and only that one.
    await expect(rail.locator("[aria-current=page]")).toHaveCount(1);
    await expect(rail.getByRole("link", { name: new RegExp(`^${job}`) })).toHaveAttribute("aria-current", "page");
  }
});
