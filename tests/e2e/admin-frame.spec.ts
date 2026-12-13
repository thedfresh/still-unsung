import { seedSignedInUser } from "../support/auth-fixtures";
import { expect, test } from "../support/e2e";

// HSA-434: the admin frame: the rail and the header. One smoke test (HSA-472), at the tablet
// project's size: the rail marks the current job on every page. The rail's badge and links are in
// `admin-rail.test.tsx` and `src/lib/admin-nav.test.ts`. Invented data only.

// HSA-502: `/admin` and `/admin/catalogue` forward to an index, and the rail marks that index.
const PAGES: { path: string; job: string }[] = [
  { path: "/admin", job: "Shows" },
  { path: "/admin/shows", job: "Shows" },
  { path: "/admin/catalogue", job: "Songs" },
  { path: "/admin/works", job: "Songs" },
  { path: "/admin/places", job: "Places" },
  { path: "/admin/lists", job: "Settings" },
  { path: "/admin/changes", job: "Changes" },
  { path: "/admin/changes/pending", job: "Changes" },
  { path: "/admin/settings", job: "Settings" },
  { path: "/admin/users", job: "Settings" },
];

// HSA-498: an `sr-only` (absolute) child far down in a pane must not make the page taller than the window.
test("absolute content in a pane does not make the page scroll", async ({ page, context, baseURL }) => {
  const admin = await seedSignedInUser("ADMIN");
  await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  await page.goto("/admin/shows");
  await expect(page.getByRole("navigation", { name: "Admin", exact: true })).toBeVisible();
  await page.evaluate(() => {
    for (const pane of document.querySelectorAll("[aria-label=List], #record")) {
      const probe = document.createElement("span");
      probe.className = "sr-only";
      probe.style.top = "6000px";
      probe.textContent = "probe";
      pane.appendChild(probe);
    }
  });
  const heights = await page.evaluate(() => ({ document: document.documentElement.scrollHeight, window: window.innerHeight }));
  expect(heights.document).toBeLessThanOrEqual(heights.window);
});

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
