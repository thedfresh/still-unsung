import { query } from "../support/auth-fixtures";
import { expect, test } from "../support/e2e";
import { expectCleanHere } from "../support/public-page";
import { seedPublicBands } from "../support/public-band-seed";
import { entity } from "../support/show-builder";

// A song with many rows (HSA-677; drawings `Ripple`, `RippleSetlists`): the list of dates with the
// gap at the right, two tabs, and the filter row on both. The band seed's seven shows of band C get
// the band's song in every show. Invented names.

/** The band seed with its song played at each of band C's seven shows; the song's address. */
async function seedSongOfSevenShows(): Promise<string> {
  const fixture = await seedPublicBands({ many: true });
  const [work] = await query<{ id: number; slug: string }>(`SELECT id, slug FROM works WHERE title = $1`, [fixture.many.song]);
  const [setType] = await query<{ setTypeId: number }>(`SELECT s."setTypeId" FROM sets s JOIN shows h ON h.id = s."showId" WHERE h.slug = $1`, [fixture.many.showSlugs[1]]);
  for (const [i, slug] of fixture.many.showSlugs.entries()) {
    if (i === 1) continue;
    const [show] = await query<{ id: number }>(`SELECT id FROM shows WHERE slug = $1`, [slug]);
    const set = await entity("SET");
    await query(`INSERT INTO sets (id, "showId", position, "setTypeId", "updatedAt") VALUES ($1, $2, 1, $3, now())`, [set, show.id, setType.setTypeId]);
    await query(`INSERT INTO segments (id, "setId", "sortKey", "workId", "updatedAt") VALUES ($1, $2, 'a', $3, now())`, [await entity("SEGMENT"), set, work.id]);
  }
  return `/songs/${work.slug}`;
}

test.describe("a song with many rows", () => {
  test("has two tabs, the filter row on both, and the gap of each date under a Gap heading; no sideways scroll at 390, 768 and 1280 px", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "This test sets its own widths.");
    const path = await seedSongOfSevenShows();
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(path);
    const tabs = page.getByRole("navigation", { name: "Views of the page" });
    await expect(tabs.getByRole("link", { name: "Performances" })).toHaveAttribute("aria-current", "page");
    for (const name of ["Dates", "Band or player", "Place", "Has a recording"]) await expect(page.getByRole("button", { name, exact: true }).first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Song", exact: true })).toHaveCount(0);
    await expect(page.locator(".gap-heads").first()).toContainText("Gap");
    await expect(page.locator(".date-key [data-gap-note]")).toHaveText("Gap: setlists since the last time");
    await expect(page.locator(".date-entry [data-dates] > p")).toHaveCount(7);
    // Each gap is level with its own date; the first performance has none.
    await expect(page.locator(".date-entry [data-gap]")).toHaveCount(6);
    await page.screenshot({ path: testInfo.outputPath("song-dates-1280.png"), fullPage: true });
    for (const width of [390, 768]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      await expectCleanHere(page, `${path} at ${width} px`);
      if (width === 390) await page.screenshot({ path: testInfo.outputPath("song-dates-390.png"), fullPage: true });
    }
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(path);
    await tabs.getByRole("link", { name: "Full setlists" }).click();
    await expect(page).toHaveURL(`${path}?view=setlists`);
    await expect(page.getByRole("button", { name: "Band or player", exact: true }).first()).toBeVisible();
    await expect(page.locator(`link[rel="canonical"]`)).toHaveAttribute("href", new RegExp(`${path}$`));
    await page.screenshot({ path: testInfo.outputPath("song-setlists-1280.png"), fullPage: true });
  });
});
