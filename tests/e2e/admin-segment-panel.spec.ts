import { randomBytes } from "node:crypto";
import type { Page } from "@playwright/test";
import { expect, test } from "../support/e2e";
import { expectCleanPage } from "../support/clean-page";
import { signInAdminAtSize } from "../support/admin-sizes";
import { waitForHydration } from "../support/hydrated";
import { addSegment, addSet, addShow, entity, freeDate, row, songWorkKind, testSetType } from "../support/show-builder";

// HSA-503, HSA-533 to HSA-535: one segment panel with two ways in. On a show, a setlist row opens it
// in the record shell's panel, and ‹ › follows the setlist, or the song's rows when the show was
// opened from a song (`?work=`). On a song, a row of "Every performance" opens it beside the list,
// and Earlier and Later step through the song's performances. Invented data only.

/** Two shows of one invented song: the first plays it twice (a reprise), with another song between. */
async function seedSong() {
  const tag = randomBytes(4).toString("hex");
  const kind = await songWorkKind();
  const work = async (title: string) => {
    const id = await entity("WORK");
    await row("works", ["id", "title", "workKindId"], [id, `${title} ${tag}`, kind]);
    return id;
  };
  const song = await work("Panel song");
  const other = await work("Other song");
  const setType = await testSetType(tag);
  // Two free dates, the earlier one first: the song's list is oldest first.
  const key = (d: { year: number; month: number; day: number }) => d.year * 10000 + d.month * 100 + d.day;
  const dates = [await freeDate(), await freeDate()].sort((a, b) => key(a) - key(b));
  const shows: number[] = [];
  for (const [i, date] of dates.entries()) shows.push(await addShow({ slug: `panel-${tag}-${i}`, ...date }));
  const first = await addSet(shows[0], setType);
  await addSegment(first, "a", { workId: song, joins: true });
  await addSegment(first, "b", { workId: other, extent: "PARTIAL" });
  await addSegment(first, "c", { workId: song });
  const second = await addSet(shows[1], setType);
  await addSegment(second, "a", { workId: other });
  await addSegment(second, "b", { workId: song });
  return { tag, song, shows };
}

const name = (title: string, rowNumber: number) => new RegExp(`^${title}, row ${rowNumber}, set 1$`);
// After a step to another show the router may keep the old show's page, hidden: take the visible one.
const panel = (page: Page) => page.locator("#segment-panel").filter({ visible: true });
const article = (page: Page, title: string, rowNumber: number) => page.getByRole("article", { name: name(title, rowNumber) }).filter({ visible: true });

/** The panel shows this row: the row is the selected one, and the panel's title is its song. */
async function expectOpen(page: Page, title: string, rowNumber: number) {
  await expect(article(page, title, rowNumber)).toHaveAttribute("aria-current", "true");
  await expect(panel(page).getByRole("heading", { level: 2, name: title, exact: true })).toBeVisible();
}

for (const size of [
  { width: 1080, height: 810 },
  { width: 1440, height: 900 },
]) {
  test.describe(`the segment panel at ${size.width} × ${size.height} (HSA-503)`, () => {
    signInAdminAtSize(size);

    test("opens from the show's setlist, steps through the setlist, and opens a card from a row's tag", async ({ page }) => {
      const seeded = await seedSong();
      await page.goto(`/admin/shows/${seeded.shows[0]}`);
      const song = `Panel song ${seeded.tag}`;
      const other = `Other song ${seeded.tag}`;
      const firstRow = article(page, song, 1);
      await expect(firstRow).toBeVisible();

      // Nothing is selected yet: the panel shows "About this show", and no row shows its tools.
      await expect(page.locator("#segment-panel")).toHaveCount(0);
      await expect(page.locator("#record-panel")).toContainText("About this show");
      await expect(page.getByRole("button", { name: /^More for .*row/ })).toHaveCount(0);
      // Every row has its segue switch (HSA-533): on for row 1, which runs into row 2.
      const secondRow = article(page, other, 2);
      await expect(firstRow.getByRole("switch", { name: /^Segue: / })).toHaveAttribute("aria-checked", "true");
      await expect(secondRow.getByRole("switch", { name: /^Segue: / })).toHaveAttribute("aria-checked", "false");

      // A click on the row's number selects it and opens the panel beside the setlist.
      const details = page.getByRole("button", { name: `Details of ${song}, row 1, set 1`, exact: true });
      await waitForHydration(details);
      await details.click();
      await expect(details).toHaveAttribute("aria-expanded", "true");
      await expectOpen(page, song, 1);
      const list = (await page.getByRole("region", { name: /^Show: / }).boundingBox())!;
      const box = (await page.locator("#record-panel").boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(list.x + list.width - 1);

      // The panel's cards are open (HSA-534).
      for (const card of ["How it was played", "Words sung", "Notes"]) {
        await expect(panel(page).getByRole("heading", { level: 2, name: card, exact: true })).toBeVisible();
      }

      // Only the selected row shows ↑ ↓ and ⋯ (HSA-533). Delete is in the ⋯ menu.
      await expect(firstRow.getByRole("button", { name: /^Move down / })).toBeVisible();
      await expect(secondRow.getByRole("button", { name: /^Move down / })).toHaveCount(0);
      await expect(secondRow.getByRole("button", { name: /^More for / })).toHaveCount(0);
      await expect(secondRow.getByRole("checkbox", { name: /^Tick / })).toBeVisible();
      await firstRow.getByRole("button", { name: /^More for / }).click();
      for (const item of ["Insert above", "Insert below", "Delete"]) await expect(page.getByRole("menuitem", { name: item })).toBeVisible();
      await page.keyboard.press("Escape");

      // A click on a row's tag opens that row at the card that holds the fact: "partial" is in How it
      // was played. (The selected row folds its tags away, so the tag is on a row not yet selected.)
      await secondRow.getByRole("button", { name: /^partial: open it in the details/ }).click();
      await expectOpen(page, other, 2);
      await expect(secondRow.getByRole("button", { name: /^Move down / })).toBeVisible();
      await expect(panel(page).getByRole("heading", { level: 2, name: "How it was played" })).toBeFocused();
      const extent = panel(page).getByRole("combobox", { name: `Extent of ${other}, row 2, set 1` });
      await expect(extent.locator("option:checked")).toHaveText("Partial");
      await expectCleanPage(page);

      // A change in the panel goes into the show's one draft.
      await extent.selectOption({ label: "Complete" });
      await expect(page.getByRole("region", { name: "Unsaved changes" })).toContainText("1 unsaved change");

      // › steps to the next row of the setlist.
      const nav = panel(page).getByRole("navigation", { name: "Rows of this setlist" });
      await nav.getByRole("button", { name: `Next row: ${song}, row 3, set 1` }).click();
      await expectOpen(page, song, 3);
    });

    test("opens from a song's performances beside the list, and steps through the song's performances", async ({ page }) => {
      const seeded = await seedSong();
      const song = `Panel song ${seeded.tag}`;
      await page.goto(`/admin/works/${seeded.song}`);
      // Every performance is in the song's list card (HSA-535): three rows, one per segment of the song.
      const list = page.getByRole("list", { name: `Every performance of ${song}` });
      const links = list.getByRole("link");
      await expect(links).toHaveCount(3);
      await expectCleanPage(page);

      // The first row opens its segment panel beside the list, on the song's page.
      const first = links.first();
      await waitForHydration(first);
      await first.click();
      await expect(page).toHaveURL(new RegExp(`/admin/works/${seeded.song}\\?.*play=\\d+`));
      await expect(first).toHaveAttribute("aria-current", "true");
      const header = page.locator("#record-panel [data-record-header]");
      await expect(header).toContainText("Performance 1 of 3");
      await expect(panel(page).getByRole("heading", { level: 2, name: "How it was played" })).toBeVisible();
      await expectCleanPage(page);

      // Later steps through the song's list: the reprise at the same show, then the next show.
      const nav = page.getByRole("navigation", { name: "Performances of this song" });
      for (const position of [2, 3]) {
        await nav.getByRole("link", { name: /^Later performance: / }).click();
        await expect(header).toContainText(`Performance ${position} of 3`);
        await expect(links.nth(position - 1)).toHaveAttribute("aria-current", "true");
      }
      await expect(nav).toContainText("No later performance.");
    });

    test("Previous performance into an earlier show opens that show's last row of the song", async ({ page }) => {
      const seeded = await seedSong();
      const song = `Panel song ${seeded.tag}`;
      await page.goto(`/admin/shows/${seeded.shows[1]}?work=${seeded.song}`);
      await expectOpen(page, song, 2);
      const nav = panel(page).getByRole("navigation", { name: "Performances of this song" });
      const previous = nav.getByRole("link", { name: /^Previous performance: Show / });
      await waitForHydration(previous);
      await previous.click();
      await expect(page).toHaveURL(new RegExp(`/admin/shows/${seeded.shows[0]}\\?work=${seeded.song}.*row=last`));
      // The earlier show plays the song twice: the panel opens on the reprise, row 3.
      await expectOpen(page, song, 3);
      await expect(panel(page)).toContainText("Performance 2 of 2 in this show");
    });

    test("a row of another song, picked from the setlist, steps through the setlist, not to other shows", async ({ page }) => {
      const seeded = await seedSong();
      const song = `Panel song ${seeded.tag}`;
      const other = `Other song ${seeded.tag}`;
      await page.goto(`/admin/shows/${seeded.shows[1]}?work=${seeded.song}`);
      await expectOpen(page, song, 2);
      const details = page.getByRole("button", { name: `Details of ${other}, row 1, set 1`, exact: true });
      await waitForHydration(details);
      await details.click();
      await expectOpen(page, other, 1);
      await expect(panel(page).getByRole("navigation", { name: "Performances of this song" })).toHaveCount(0);
      const nav = panel(page).getByRole("navigation", { name: "Rows of this setlist" });
      await expect(nav.getByRole("link")).toHaveCount(0);
      await nav.getByRole("button", { name: `Next row: ${song}, row 2, set 1` }).click();
      await expectOpen(page, song, 2);
      await expect(page).toHaveURL(new RegExp(`/admin/shows/${seeded.shows[1]}\\?`));
    });

    test("a show with no row of the song in the draft still links to the song's other show", async ({ page }) => {
      const seeded = await seedSong();
      const song = `Panel song ${seeded.tag}`;
      await page.goto(`/admin/shows/${seeded.shows[1]}?work=${seeded.song}`);
      await expectOpen(page, song, 2);
      // Take the song's row off in the draft.
      const more = article(page, song, 2).getByRole("button", { name: /^More for / });
      await waitForHydration(more);
      await more.click();
      await page.getByRole("menuitem", { name: "Delete" }).click();
      await expect(panel(page)).toContainText("This show has no row of the song now.");
      const previous = panel(page).getByRole("link", { name: /^Previous performance: Show / });
      await expect(previous).toBeVisible();
      await expectCleanPage(page);
      await previous.click();
      await expect(page).toHaveURL(new RegExp(`/admin/shows/${seeded.shows[0]}\\?`));
      await expectOpen(page, song, 3);
    });
  });
}
