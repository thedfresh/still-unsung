import { seedSignedInUser } from "../support/auth-fixtures";
import { expectCleanPage } from "../support/clean-page";
import { expect, test } from "../support/e2e";

// HSA-434: the admin frame: the rail, the header line of 40 px, and panes that scroll on their own.
// The three sizes are the iPad landscape, a desktop and a large desktop. Invented data only.

const SIZES = [
  { name: "iPad landscape", width: 1180, height: 820 },
  { name: "desktop", width: 1440, height: 900 },
  { name: "large desktop", width: 1920, height: 1080 },
];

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

for (const size of SIZES) {
  test.describe(`the admin frame at ${size.name} (${size.width}×${size.height})`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    test.beforeEach(async ({ context, baseURL }, testInfo) => {
      test.skip(testInfo.project.name !== "desktop", "The sizes are set by this test, not by the project.");
      const admin = await seedSignedInUser("ADMIN");
      await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
    });

    test("shows the rail with the current job, a header of one line, and no window scroll", async ({ page }) => {
      for (const { path, job } of PAGES) {
        await page.goto(path);
        const rail = page.getByRole("navigation", { name: "Admin", exact: true });
        await expect(rail).toBeVisible();
        // The current job is marked, and only that one.
        await expect(rail.locator("[aria-current=page]")).toHaveCount(1);
        await expect(rail.getByRole("link", { name: new RegExp(`^${job}`) })).toHaveAttribute("aria-current", "page");

        // The page does not scroll as a whole; the old link bar is gone.
        const overflow = await page.evaluate(() => ({ scroll: document.documentElement.scrollHeight, view: window.innerHeight }));
        expect(overflow.scroll, path).toBeLessThanOrEqual(overflow.view);
        await expect(page.getByRole("link", { name: "Admin home" })).toHaveCount(0);
        const header = (await page.locator("header").first().boundingBox())!;
        expect(Math.round(header.height), path).toBe(40);
      }
    });

    test("has rail targets of 44 px or more, each with a label and a focus ring, and passes axe", async ({ page }) => {
      await page.goto("/admin/catalogue");
      const links = page.getByRole("navigation", { name: "Admin", exact: true }).getByRole("link");
      await expect(links).toHaveCount(5);
      for (const link of await links.all()) {
        const box = (await link.boundingBox())!;
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(((await link.innerText()).trim().split("\n")[0] ?? "").length).toBeGreaterThan(0);
        await link.focus();
        await expect(link).toHaveCSS("outline-style", "solid");
      }
      // The badge keeps its slot and its name.
      await expect(page.getByRole("link", { name: /^Changes\s*0 open previews to review/ })).toBeVisible();
      await expectCleanPage(page);
    });

    test("keeps the rail and the header in place while the user moves between pages", async ({ page }) => {
      await page.goto("/admin/shows");
      const rail = page.getByRole("navigation", { name: "Admin", exact: true });
      await rail.evaluate((el) => el.setAttribute("data-same-node", "yes"));
      await rail.getByRole("link", { name: /^Catalogue/ }).click();
      await expect(page).toHaveURL(/\/admin\/catalogue$/);
      await expect(page.getByRole("navigation", { name: "Admin", exact: true })).toHaveAttribute("data-same-node", "yes");
      await page.getByRole("navigation", { name: "Admin", exact: true }).getByRole("link", { name: /^Settings/ }).click();
      await expect(page).toHaveURL(/\/admin\/settings$/);
      await expect(page.getByRole("navigation", { name: "Admin", exact: true })).toHaveAttribute("data-same-node", "yes");
      await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toBeVisible();
    });

    test("reaches the sources and the open previews from the catalogue page", async ({ page }) => {
      await page.goto("/admin/works");
      await page.getByRole("navigation", { name: "Admin", exact: true }).getByRole("link", { name: /^Catalogue/ }).click();
      await expect(page).toHaveURL(/\/admin\/catalogue$/);
      await expect(page.getByRole("link", { name: "Sources", exact: true })).toBeVisible();
      await expect(page.getByRole("link", { name: "Open previews", exact: true })).toBeVisible();
    });
  });
}
