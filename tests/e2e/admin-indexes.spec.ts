import { randomBytes, randomInt } from "node:crypto";
import type { Page } from "@playwright/test";
import { expect, test } from "../support/e2e";
import { signInAdminAtSize } from "../support/admin-sizes";
import { expectCleanPage } from "../support/clean-page";
import { query } from "../support/auth-fixtures";
import { seedBand, seedPlace, seedSource } from "../support/record-editor-e2e";
import { addShow, entity, row, songWorkKind } from "../support/show-builder";

// HSA-502, HSA-548: the full-width indexes. Every index holds all its rows, with no pager. At 900 px
// and wider the page stays still and the grid scrolls in its card, with its header row in view. A
// show opens at the full width, and "Back to Shows" opens the index with its search, chips and sort,
// scrolled to the show. The page passes axe. At the tablet (1080 px), at 1180 px and at a desktop.
// Invented data only.

const SEEDED = 60;

/** How many shows the Shows index finds in a year: a show that runs into the next year is in both. */
async function showsInYear(year: number): Promise<number> {
  const rows = await query<{ n: number }>(`SELECT count(*)::int AS n FROM shows WHERE "dateYear" <= $1 AND COALESCE("dateEndYear", "dateYear") >= $1`, [year]);
  return rows[0].n;
}

/**
 * 60 shows in one year that no other seed holds: more rows than the window holds. The year must be
 * empty before and hold only these shows after: two seeds that pick one year at once both see 120
 * shows and both try another year.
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

/** 25 records of each catalogue kind, so each catalogue index holds more rows than the window. */
async function seedCatalogue(): Promise<void> {
  const tag = randomBytes(4).toString("hex");
  const kind = await songWorkKind();
  for (let i = 0; i < 25; i += 1) {
    await row("works", ["id", "title", "slug", "workKindId"], [await entity("WORK"), `Invented Tune ${tag} ${i}`, `invented-tune-${tag}-${i}`, kind]);
    await row("people", ["id", "name", "key"], [await entity("PERSON"), `Invented Player ${tag} ${i}`, `invented-player-${tag}-${i}`]);
    await seedBand(`Invented Band ${tag} ${i}`);
    await seedPlace(`Invented Hall ${tag} ${i}`);
    await seedSource(`Invented Source ${tag} ${i}`);
  }
}

/** Scroll the grid of the index open now to its end; check that the page did not scroll. */
async function expectGridScrollsToItsEnd(page: Page, size: { height: number }) {
  const grid = page.locator("[data-grid-scroll]");
  const rows = grid.locator("[id^=row-]");
  await expect(rows.first()).toBeVisible();
  expect(await grid.evaluate((box) => box.scrollHeight > box.clientHeight)).toBe(true);

  // Scroll with the wheel, as a user does, until the grid can go no further.
  await rows.first().hover();
  for (let i = 0; i < 20; i += 1) await page.mouse.wheel(0, 1000);
  await expect.poll(() => grid.evaluate((box) => Math.ceil(box.scrollTop + box.clientHeight) >= box.scrollHeight)).toBe(true);
  await expect(rows.last()).toBeInViewport();
  // The header row stays in view, at the top of the grid.
  const header = grid.getByRole("row").first();
  await expect(header).toBeInViewport();
  const [headerBox, gridBox] = [(await header.boundingBox())!, (await grid.boundingBox())!];
  expect(Math.abs(headerBox.y - gridBox.y)).toBeLessThanOrEqual(1);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(size.height);
}

for (const size of [
  { width: 1080, height: 810 },
  { width: 1180, height: 820 },
  { width: 1440, height: 900 },
]) {
  test.describe(`the admin indexes at ${size.width} × ${size.height} (HSA-502, HSA-548)`, () => {
    signInAdminAtSize(size);

    test("the Shows index holds every row, and its grid scrolls on its own to its end", async ({ page }) => {
      const { year } = await seedYear();
      await page.goto(`/admin/shows?year=${year}`);
      await expect(page.locator("[data-grid-scroll] [id^=row-]")).toHaveCount(SEEDED);
      await expect(page.getByRole("complementary", { name: "List" })).toHaveCount(0);
      await expect(page.getByRole("link", { name: "Next page" })).toHaveCount(0);
      await expectGridScrollsToItsEnd(page, size);
    });

    test("each catalogue index scrolls in its grid to its last row, with the header in view", async ({ page }) => {
      await seedCatalogue();
      for (const path of ["/admin/works", "/admin/people", "/admin/bands", "/admin/places?type=all", "/admin/sources"]) {
        await page.goto(path);
        await expectGridScrollsToItsEnd(page, size);
      }
    });

    test("the Changes log keeps its pages, and its grid scrolls in its card with the header in view", async ({ page }) => {
      // 50 old changes: the first page holds 50 rows, more than the window holds. They are dated
      // long ago, so the changes of other tests stay on the first page.
      const [user] = await query<{ id: string }>(`SELECT id FROM users WHERE role = 'ADMIN' LIMIT 1`);
      await query(
        `INSERT INTO changesets ("userId", path, status, summary, "ownKnowledge", "appliedAt") SELECT $1, 'ADMIN', 'APPLIED', 'Invented change ' || n, true, timestamp '1990-01-01' + n * interval '1 minute' FROM generate_series(1, 50) n`,
        [user.id],
      );
      await page.goto("/admin/changes");
      const grid = page.getByRole("table", { name: "Log of changes" });
      const rows = grid.locator("[id^=row-]");
      await expect(rows).toHaveCount(50);
      await expect(page.getByRole("navigation", { name: "Pages of changes" })).toHaveCount(1);
      expect(await grid.evaluate((card) => card.scrollHeight > card.clientHeight)).toBe(true);
      await rows.first().hover();
      for (let i = 0; i < 20; i += 1) await page.mouse.wheel(0, 1000);
      await expect(rows.last()).toBeInViewport();
      await expect(grid.getByRole("row").first()).toBeInViewport();
      expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(size.height);
    });

    test("a show opens at the full width, and Back to Shows restores the search, the chips, the sort and the scroll", async ({ page }) => {
      const { year, ids } = await seedYear();
      await page.goto(`/admin/shows?year=${year}`);
      const grid = page.getByRole("table", { name: "Shows" });
      await expect(grid.locator("[id^=row-]")).toHaveCount(SEEDED);

      // The grid opens oldest first. A tap on the Date heading, the sort in force, turns it: newest first.
      const date = grid.getByRole("columnheader", { name: "Date" });
      await expect(date).toHaveAttribute("aria-sort", "ascending");
      await date.getByRole("button").click();
      await expect(date).toHaveAttribute("aria-sort", "descending");
      await expect(page).toHaveURL(new RegExp(`/admin/shows\\?dir=desc&year=${year}$`));

      // The search narrows the grid with no page load: shows of February only.
      const box = page.getByRole("searchbox", { name: /^Search by date/ });
      await box.fill(`${year}-02`);
      await expect(page).toHaveURL(new RegExp(`/admin/shows\\?q=${year}-02&dir=desc&year=${year}$`));
      await expect(grid.locator("[id^=row-]")).toHaveCount(28);

      // Newest first: the 21st row is 8 February, the 36th show made.
      const target = ids[35];
      const link = page.locator(`#row-${target} a`);
      await link.scrollIntoViewIfNeeded();
      await link.click();
      await expect(page).toHaveURL(new RegExp(`/admin/shows/${target}\\?q=${year}-02&dir=desc&year=${year}$`));
      await expect(page.getByRole("complementary", { name: "List" })).toHaveCount(0);

      await page.getByRole("link", { name: "Back to Shows" }).click();
      await expect(page).toHaveURL(new RegExp(`/admin/shows\\?q=${year}-02&dir=desc&year=${year}&at=${target}$`));
      await expect(box).toHaveValue(`${year}-02`);
      await expect(page.getByRole("link", { name: `Clear the filter: ${year}` })).toBeVisible();
      await expect(grid.getByRole("columnheader", { name: "Date" })).toHaveAttribute("aria-sort", "descending");
      await expect(grid.locator("[id^=row-]")).toHaveCount(28);
      await expect(page.locator(`#row-${target}`)).toBeInViewport();
      await expect(link).toBeFocused();

      // The browser's Back from the record restores them too.
      await link.click();
      await expect(page).toHaveURL(new RegExp(`/admin/shows/${target}\\?`));
      await page.goBack();
      await expect(box).toHaveValue(`${year}-02`);
      await expect(grid.getByRole("columnheader", { name: "Date" })).toHaveAttribute("aria-sort", "descending");
      await expect(grid.locator("[id^=row-]")).toHaveCount(28);
    });

    test("the Shows index and a catalogue index pass axe", async ({ page }) => {
      const { year } = await seedYear();
      await page.goto(`/admin/shows?year=${year}`);
      await expect(page.locator("[data-grid-scroll] [id^=row-]")).toHaveCount(SEEDED);
      await expectCleanPage(page);
      await seedPlace(`Invented Hall ${randomBytes(4).toString("hex")}`);
      await page.goto("/admin/places?type=all");
      await expect(page.locator("[data-grid-scroll] [id^=row-]").first()).toBeVisible();
      await expectCleanPage(page);
    });
  });
}
