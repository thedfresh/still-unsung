import type { Locator } from "@playwright/test";
import { expect, test } from "../support/e2e";
import { query } from "../support/auth-fixtures";
import { addShow } from "../support/show-builder";
import { expectCleanHere } from "../support/public-page";

// HSA-441: the previous and next show on the public show page, at phone, tablet and desktop
// widths. The browser tests share one database, and a retry leaves the shows of the first try, so
// each run picks its own far-future year for the walk. The last show is on 9999-12-31: a show
// that ties with it on the date goes by ID, so the newest one is last.

/** The link is on screen, at least 44 px high. */
async function expectTapTarget(link: Locator) {
  await expect(link).toBeVisible();
  expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
}

test.describe("Previous and next show", () => {
  test("walk the shows in index order, skip a private show, stop at the last show, and sit on one line", async ({ page }) => {
    const tag = Math.random().toString(36).slice(2, 8);
    const year = 9000 + Math.floor(Math.random() * 990);
    const slug = (name: string) => `neighbour-${name}-${tag}`;
    await addShow({ slug: slug("one"), year, month: 1, day: 10 });
    await addShow({ slug: slug("hidden"), year, month: 2, day: 10, isPublic: false });
    await addShow({ slug: slug("two"), year, month: 3 });
    await addShow({ slug: slug("three"), year, month: 4, day: 10 });
    await addShow({ slug: slug("last"), year: 9999, month: 12, day: 31 });

    // The middle show: both links, at the top and at the foot, naming the shows beside it.
    await page.goto(`/shows/${slug("two")}`);
    for (const where of ["top", "bottom"]) {
      const nav = page.locator(`nav[data-show-neighbours="${where}"]`);
      const previous = nav.getByRole("link", { name: new RegExp(`^Previous show: ${year}-01-10`) });
      const next = nav.getByRole("link", { name: new RegExp(`^Next show: ${year}-04-10`) });
      await expect(previous).toHaveAttribute("href", `/shows/${slug("one")}`);
      await expect(next).toHaveAttribute("href", `/shows/${slug("three")}`);
      await previous.scrollIntoViewIfNeeded();
      await expectTapTarget(previous);
      await expectTapTarget(next);
      const [a, b] = [(await previous.boundingBox())!, (await next.boundingBox())!];
      expect(Math.abs(a.y - b.y), `the two links of the ${where} row share one line`).toBeLessThan(a.height);
    }
    await expectCleanHere(page);

    // The first show goes to the month-only show: the private show between them is skipped.
    await page.goto(`/shows/${slug("one")}`);
    await page.locator('nav[data-show-neighbours="top"]').getByRole("link", { name: new RegExp(`^Next show: ${year}-03`) }).click();
    await expect(page).toHaveURL(new RegExp(`/shows/${slug("two")}$`));
    // Back returns to the show it came from.
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/shows/${slug("one")}$`));

    // The last show has a Previous link and no Next link, at the top and at the foot. The other
    // browser projects add their own last show on the same date at the same time: one that is newer
    // goes after this one. Then the Next link names such a show, and the check holds the same.
    await page.goto(`/shows/${slug("last")}`);
    const later = await query<{ slug: string }>(
      `SELECT sh.slug FROM shows sh WHERE sh."dateYear" = 9999 AND sh."dateMonth" = 12 AND sh."dateDay" = 31 AND sh.id > (SELECT id FROM shows WHERE slug = $1) ORDER BY sh.id LIMIT 1`,
      [slug("last")],
    );
    for (const where of ["top", "bottom"]) {
      const nav = page.locator(`nav[data-show-neighbours="${where}"]`);
      await expect(nav.getByRole("link", { name: /^Previous show: / })).toBeVisible();
      const next = nav.getByRole("link", { name: /^Next show/ });
      if (later.length === 0) await expect(next).toHaveCount(0);
      else await expect(next).toHaveAttribute("href", `/shows/${later[0].slug}`);
    }
  });
});
