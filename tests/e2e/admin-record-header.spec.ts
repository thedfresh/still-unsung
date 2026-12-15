import { randomBytes, randomInt } from "node:crypto";
import { expect, test } from "../support/e2e";
import { signInAdminAtSize } from "../support/admin-sizes";
import { expectCleanPage } from "../support/clean-page";
import { query } from "../support/auth-fixtures";
import { addShow } from "../support/show-builder";
import { seedBookText } from "../support/lyric-work-seed";
import { waitForHydration } from "../support/hydrated";

// HSA-516: one record header on every record. Its previous and next links step through the index
// the user came from and keep the index's filters on every step; "Back to Shows" after two steps
// opens that index at the last show. The links are part of the page, so they stay after a move
// from another admin page (HSA-496), and only one set shows. The lyric page has the same header and
// the one save bar. At the tablet (1080 px) and a desktop. Invented data only.

/** Three shows in one year that no other seed holds, oldest first. */
async function seedYear(): Promise<{ year: number; ids: number[] }> {
  const count = async (year: number) =>
    (await query<{ n: number }>(`SELECT count(*)::int AS n FROM shows WHERE "dateYear" <= $1 AND COALESCE("dateEndYear", "dateYear") >= $1`, [year]))[0].n;
  for (;;) {
    const year = 1500 + randomInt(0, 300);
    if ((await count(year)) > 0) continue;
    const tag = randomBytes(4).toString("hex");
    const ids: number[] = [];
    for (let i = 0; i < 3; i += 1) ids.push(await addShow({ slug: `invented-${tag}-${i}`, year, month: 3, day: 1 + i }));
    if ((await count(year)) === 3) return { year, ids };
  }
}

const steps = (page: import("@playwright/test").Page) => page.getByRole("main").getByRole("navigation", { name: "Shows in this list" });

for (const size of [
  { width: 1080, height: 810 },
  { width: 1440, height: 900 },
]) {
  test.describe(`the record header at ${size.width} × ${size.height} (HSA-516)`, () => {
    signInAdminAtSize(size);

    test("Next keeps the index's filters on every step, and Back to Shows opens the index at the last show", async ({ page }) => {
      const { year, ids } = await seedYear();
      await page.goto(`/admin/shows?dir=desc&year=${year}`);
      await page.locator(`#row-${ids[2]} a`).click();
      await expect(page).toHaveURL(new RegExp(`/admin/shows/${ids[2]}\\?dir=desc&year=${year}$`));
      // The show is in the record shell (HSA-533): one header, at the top of the panel.
      await expect(page.locator("#record-panel [data-record-header]")).toHaveCount(1);

      // Newest first: Next is the show before by date.
      for (const [from, id] of [
        [ids[2], ids[1]],
        [ids[1], ids[0]],
      ]) {
        const next = steps(page).getByRole("link", { name: /^Next → show: / });
        await expect(next).toHaveAttribute("href", `/admin/shows/${id}?dir=desc&year=${year}`);
        await next.click();
        await expect(page).toHaveURL(new RegExp(`/admin/shows/${id}\\?dir=desc&year=${year}$`));
        // The header is the new show's: its Previous link goes back to the show it came from.
        await expect(steps(page).getByRole("link", { name: /^← Previous show: / })).toHaveAttribute("href", `/admin/shows/${from}?dir=desc&year=${year}`);
      }
      await expect(steps(page)).toHaveCount(1);
      await expect(steps(page).getByText("Last →")).toBeVisible();

      await page.getByRole("link", { name: "Back to Shows" }).click();
      await expect(page).toHaveURL(new RegExp(`/admin/shows\\?dir=desc&year=${year}&at=${ids[0]}$`));
      await expect(page.getByRole("columnheader", { name: "Date" })).toHaveAttribute("aria-sort", "descending");
      await expect(page.locator(`#row-${ids[0]}`)).toBeInViewport();
    });

    test("after a move from another admin page to a show, the header holds one set of previous and next links", async ({ page }) => {
      const { year, ids } = await seedYear();
      await page.goto("/admin/works");
      await page.getByRole("navigation", { name: "Admin", exact: true }).getByRole("link", { name: "Shows" }).click();
      // The year is a choice chip above the index grid (HSA-530). A choice before hydration is lost.
      const yearChip = page.getByRole("list", { name: "Filters" }).getByRole("combobox", { name: "Year" });
      await waitForHydration(yearChip);
      await yearChip.selectOption(String(year));
      await expect(page).toHaveURL(new RegExp(`/admin/shows\\?year=${year}$`));
      await page.locator(`#row-${ids[1]} a`).click();
      await expect(page).toHaveURL(new RegExp(`/admin/shows/${ids[1]}\\?year=${year}$`));

      // Oldest first: the links stay after the page hydrates.
      await expect(steps(page).getByRole("link", { name: /^← Previous show: / })).toHaveAttribute("href", `/admin/shows/${ids[0]}?year=${year}`);
      await expect(steps(page).getByRole("link", { name: /^Next → show: / })).toHaveAttribute("href", `/admin/shows/${ids[2]}?year=${year}`);
      await expect(page.getByRole("navigation", { name: "Shows in this list" })).toHaveCount(1);

      // Show to show: still exactly one visible set of links, for the new show.
      await steps(page).getByRole("link", { name: /^Next → show: / }).click();
      await expect(page).toHaveURL(new RegExp(`/admin/shows/${ids[2]}\\?year=${year}$`));
      await expect(page.getByRole("navigation", { name: "Shows in this list" })).toHaveCount(1);
      await expect(steps(page).getByRole("link", { name: /^← Previous show: / })).toHaveAttribute("href", `/admin/shows/${ids[1]}?year=${year}`);
      await expect(steps(page)).toBeVisible();
    });

    test("the show's ⋯ menu holds every record action, the Public page included; the page passes axe", async ({ page }) => {
      const { year, ids } = await seedYear();
      await page.goto(`/admin/shows/${ids[0]}?year=${year}`);
      await expect(page.getByRole("banner").getByRole("link", { name: /^Public page/ })).toHaveCount(0);
      await page.getByRole("button", { name: "More for this show" }).click();
      const menu = page.getByRole("menu");
      await expect(menu.getByRole("menuitem", { name: "Public page" })).toBeVisible();
      await expect(menu.getByRole("menuitem", { name: "History" })).toBeVisible();
      await expect(menu.getByRole("menuitem").last()).toHaveText(/Delete this show/);
      await page.keyboard.press("Escape");
      await expectCleanPage(page);
    });

    test("the lyric page has the record header and the one save bar at its foot, and passes axe", async ({ page }) => {
      const work = await seedBookText();
      await page.goto(`/admin/works/${work.workId}/lyrics`);
      // The lyric page is in the record shell (HSA-540): the list card names the song, and the
      // panel's header names the version that is open.
      await expect(page.getByRole("region", { name: `Work · Lyrics: ${work.title}` })).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).toContainText("Book text");
      await expect(page.locator("[data-record-header]")).toHaveCount(1);
      await expect(page.getByRole("navigation", { name: "Work or lyrics" })).toBeVisible();
      const bar = page.getByRole("region", { name: "Unsaved changes" });
      await expect(bar).toHaveCount(1);
      await expect(bar.getByText("No unsaved changes")).toBeInViewport();
      await expectCleanPage(page);
    });
  });
}
