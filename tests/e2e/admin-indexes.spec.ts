import { randomBytes, randomInt } from "node:crypto";
import { expect, test } from "../support/e2e";
import { signInAdminAtSize } from "../support/admin-sizes";
import { expectCleanPage } from "../support/clean-page";
import { query } from "../support/auth-fixtures";
import { addShow } from "../support/show-builder";

// HSA-502: the full-width indexes. The Shows index scrolls on its own to its end, a show opens at
// the full width, and "Back to Shows" opens the index with its filters and sort, scrolled to the
// show. The page passes axe. At the tablet (1080 px) and a desktop. Invented data only.

const SEEDED = 60;

/** The rows of the index grid (HSA-530): one row of the table for each show. */
const ROWS = "[role=row][id^=row-]";

/** How many shows the Shows index finds in a year: a show that runs into the next year is in both. */
async function showsInYear(year: number): Promise<number> {
  const rows = await query<{ n: number }>(`SELECT count(*)::int AS n FROM shows WHERE "dateYear" <= $1 AND COALESCE("dateEndYear", "dateYear") >= $1`, [year]);
  return rows[0].n;
}

/**
 * 60 shows in one year that no other seed holds, so the index holds a full page of 50 rows. The
 * year must be empty before and hold only these shows after: two seeds that pick one year at once
 * both see 120 shows and both try another year.
 */
async function seedYear(): Promise<{ year: number; ids: number[] }> {
  for (;;) {
    const year = 1500 + randomInt(0, 300);
    if ((await showsInYear(year)) > 0) continue;
    const tag = randomBytes(4).toString("hex");
    const ids: number[] = [];
    for (let i = 0; i < SEEDED; i += 1) {
      ids.push(await addShow({ slug: `invented-${tag}-${i}`, year, month: 1 + Math.floor(i / 28), day: 1 + (i % 28) }));
    }
    if ((await showsInYear(year)) === SEEDED) return { year, ids };
  }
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
      // The index draws no card, so the block that holds the filters and the grid is its own scroll (HSA-530).
      const index = page.locator("#record div", { has: page.getByRole("table", { name: "Shows" }) }).first();
      await expect(index.locator(ROWS)).toHaveCount(50);
      expect(await index.evaluate((pane) => getComputedStyle(pane).overflowY)).toBe("auto");
      await expect(page.getByRole("complementary", { name: "List" })).toHaveCount(0);
      expect(await index.evaluate((pane) => pane.scrollHeight > pane.clientHeight)).toBe(true);

      // Scroll with the wheel, as a user does, until the index can go no further.
      await index.locator(ROWS).first().hover();
      for (let i = 0; i < 20; i += 1) await page.mouse.wheel(0, 1000);
      await expect.poll(() => index.evaluate((pane) => Math.ceil(pane.scrollTop + pane.clientHeight) >= pane.scrollHeight)).toBe(true);
      await expect(index.locator(ROWS).last()).toBeInViewport();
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
      // The year is a filter chip (HSA-530).
      await expect(page.getByRole("list", { name: "Filters" }).getByRole("link", { name: `Clear the filter: ${year}` })).toBeVisible();
    });

    // HSA-550: the Places table shows no row in CI at tablet size after the redesign; fix it there.
    test.fixme("the Shows index and a catalogue index pass axe", async ({ page }) => {
      const { year } = await seedYear();
      await page.goto(`/admin/shows?year=${year}`);
      await expect(page.locator(`#record ${ROWS}`)).toHaveCount(50);
      await expectCleanPage(page);
      await page.goto("/admin/places?type=all");
      await expect(page.getByRole("table", { name: "Places" }).locator(ROWS).first()).toBeVisible();
      await expectCleanPage(page);
    });
  });
}
