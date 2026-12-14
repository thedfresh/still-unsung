import { randomBytes, randomInt } from "node:crypto";
import { expect, test } from "../support/e2e";
import { signInAdminAtSize } from "../support/admin-sizes";
import { expectCleanPage } from "../support/clean-page";
import { addShow } from "../support/show-builder";

// HSA-502: the full-width indexes. The Shows index scrolls on its own to its end, a show opens at
// the full width, and "Back to Shows" opens the index with its filters and sort, scrolled to the
// show. The page passes axe. At the tablet (1080 px) and a desktop. Invented data only.

/** 60 shows in one year that no other test uses, so the index holds a full page of 50 rows. */
async function seedYear(): Promise<{ year: number; ids: number[] }> {
  const year = 1500 + randomInt(0, 300);
  const tag = randomBytes(4).toString("hex");
  const ids: number[] = [];
  for (let i = 0; i < 60; i += 1) {
    ids.push(await addShow({ slug: `invented-${tag}-${i}`, year, month: 1 + Math.floor(i / 28), day: 1 + (i % 28) }));
  }
  return { year, ids };
}

for (const size of [
  { width: 1080, height: 810 },
  { width: 1440, height: 900 },
]) {
  test.describe(`the admin indexes at ${size.width} × ${size.height} (HSA-502)`, () => {
    signInAdminAtSize(size);

    test("the Shows index scrolls on its own to its end, and the window does not scroll", async ({ page }) => {
      const { year } = await seedYear();
      await page.goto(`/admin/shows?year=${year}`);
      const index = page.locator("#record");
      await expect(index.locator("li[id^=row-]")).toHaveCount(50);
      await expect(page.getByRole("complementary", { name: "List" })).toHaveCount(0);
      expect(await index.evaluate((pane) => pane.scrollHeight > pane.clientHeight)).toBe(true);

      // Scroll with the wheel, as a user does, until the index can go no further.
      await index.locator("li[id^=row-]").first().hover();
      for (let i = 0; i < 20; i += 1) await page.mouse.wheel(0, 1000);
      await expect.poll(() => index.evaluate((pane) => Math.ceil(pane.scrollTop + pane.clientHeight) >= pane.scrollHeight)).toBe(true);
      await expect(index.locator("li[id^=row-]").last()).toBeInViewport();
      await expect(page.getByRole("link", { name: "Next page" })).toBeInViewport();
      expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(size.height);
    });

    test("a show opens at the full width, and Back to Shows restores the filters, the sort and the scroll", async ({ page }) => {
      const { year, ids } = await seedYear();
      await page.goto(`/admin/shows?year=${year}&sort=newest`);
      // Newest first: the 41st row of the page is the 20th show made.
      const target = ids[19];
      const link = page.locator(`#row-${target} a`);
      await link.scrollIntoViewIfNeeded();
      await link.click();
      await expect(page).toHaveURL(new RegExp(`/admin/shows/${target}\\?year=${year}&sort=newest$`));
      await expect(page.getByRole("complementary", { name: "List" })).toHaveCount(0);

      await page.getByRole("link", { name: "Back to Shows" }).click();
      await expect(page).toHaveURL(new RegExp(`/admin/shows\\?year=${year}&sort=newest&at=${target}$`));
      await expect(page.getByRole("combobox", { name: "Sort by" })).toHaveValue("newest");
      await expect(page.locator(`#row-${target}`)).toBeInViewport();
      await expect(link).toBeFocused();
      await expect(page.getByRole("navigation", { name: "Year" }).getByRole("link", { name: String(year) })).toHaveAttribute("aria-current", "true");
    });

    test("the Shows index and a catalogue index pass axe", async ({ page }) => {
      const { year } = await seedYear();
      await page.goto(`/admin/shows?year=${year}`);
      await expect(page.locator("#record li[id^=row-]")).toHaveCount(50);
      await expectCleanPage(page);
      await page.goto("/admin/places?type=all");
      await expect(page.getByText(/Page \d+ of \d+\./)).toBeVisible();
      await expectCleanPage(page);
    });
  });
}
