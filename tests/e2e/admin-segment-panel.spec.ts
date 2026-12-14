import { randomBytes } from "node:crypto";
import type { Page } from "@playwright/test";
import { expect, test } from "../support/e2e";
import { expectCleanPage } from "../support/clean-page";
import { signInAdminAtSize } from "../support/admin-sizes";
import { waitForHydration } from "../support/hydrated";
import { addSegment, addSet, addShow, entity, freeDate, row, songWorkKind, testSetType } from "../support/show-builder";
import { openGroup } from "../support/record-editor-e2e";

// HSA-503: one segment panel with two ways in: a show's setlist (show order) and a song's
// "Every performance" (date order). ‹ › follows the list the user came from. Invented data only.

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
// After a step to another show the router may keep the old show's page, hidden: take the visible panel.
const panel = (page: Page) => page.locator("#segment-panel").filter({ visible: true });

for (const size of [
  { width: 1080, height: 810 },
  { width: 1440, height: 900 },
]) {
  test.describe(`the segment panel at ${size.width} × ${size.height} (HSA-503)`, () => {
    signInAdminAtSize(size);

    test("opens from the show's setlist, steps through the setlist, and opens a group from a row's tag", async ({ page }) => {
      const seeded = await seedSong();
      await page.goto(`/admin/shows/${seeded.shows[0]}`);
      const song = `Panel song ${seeded.tag}`;
      const other = `Other song ${seeded.tag}`;
      const firstRow = page.getByRole("article", { name: name(song, 1) });
      await expect(firstRow).toBeVisible();

      // Nothing is selected yet: the panel asks for a row, and no row shows its tools.
      await expect(panel(page)).toContainText("Pick a row of the setlist");
      await expect(page.getByRole("button", { name: /^More for .*row/ })).toHaveCount(0);
      // The segue that is on shows as ">" between rows 1 and 2; the row says it in words.
      await expect(page.getByTestId("segue-mark")).toHaveCount(1);

      // A click on the row's number selects it and opens the panel beside the setlist.
      const details = page.getByRole("button", { name: `Details of ${song}, row 1, set 1`, exact: true });
      await waitForHydration(details);
      await details.click();
      await expect(details).toHaveAttribute("aria-expanded", "true");
      await expect(panel(page).getByRole("heading", { name: `${song}, row 1, set 1` })).toBeVisible();
      const setlist = (await page.locator("[data-column='setlist']").boundingBox())!;
      const box = (await panel(page).boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(setlist.x + setlist.width - 1);
      // The setlist column fits its titles: about 420 px.
      expect(Math.abs(setlist.width - 420)).toBeLessThanOrEqual(2);

      // The four groups start as one-line summaries.
      for (const group of ["Words sung", "How", "Who", "Notes and citations"]) {
        await expect(panel(page).getByRole("button", { name: group, exact: true })).toHaveAttribute("aria-expanded", "false");
      }

      // Only the selected row shows → segue and ⋯; every row shows ↑ ↓ (HSA-528). Delete is in the ⋯ menu, in red.
      await expect(firstRow.getByRole("button", { name: /^Segue: / })).toHaveAttribute("aria-pressed", "true");
      await expect(firstRow.getByRole("button", { name: /^Move down / })).toBeVisible();
      const secondRow = page.getByRole("article", { name: name(other, 2) });
      await expect(secondRow.getByRole("button", { name: /^Move down / })).toBeVisible();
      await expect(secondRow.getByRole("button", { name: /^Segue: / })).toHaveCount(0);
      await expect(secondRow.getByRole("button", { name: /^More for / })).toHaveCount(0);
      await expect(secondRow.getByRole("checkbox", { name: /^Tick / })).toBeVisible();
      await firstRow.getByRole("button", { name: /^More for / }).click();
      for (const item of ["Insert above", "Insert below", "Delete"]) await expect(page.getByRole("menuitem", { name: item })).toBeVisible();
      await page.keyboard.press("Escape");

      // › steps to the next row of the setlist.
      const nav = panel(page).getByRole("navigation", { name: "Rows of this setlist" });
      await nav.getByRole("button", { name: `Next row: ${other}, row 2, set 1` }).click();
      await expect(panel(page).getByRole("heading", { name: `${other}, row 2, set 1` })).toBeVisible();
      await expect(secondRow.getByRole("button", { name: /^Move down / })).toBeVisible();

      // A click on a row's tag opens the panel at the group that holds the fact: "partial" is in How.
      await secondRow.getByRole("button", { name: /^partial: open it in the details/ }).click();
      await expect(panel(page).getByRole("button", { name: "How", exact: true })).toHaveAttribute("aria-expanded", "true");
      await expect(panel(page).getByRole("radiogroup", { name: "Extent" }).getByRole("radio", { name: "Partial" })).toBeChecked();
      await expectCleanPage(page);

      // A change in the panel goes into the show's one draft.
      await panel(page).getByRole("radiogroup", { name: "Extent" }).getByRole("radio", { name: "Complete" }).click();
      await expect(page.getByRole("region", { name: "Unsaved changes" })).toContainText("1 unsaved change");
    });

    test("opens from a song's performances and steps through the song's rows, then to its next show", async ({ page }) => {
      const seeded = await seedSong();
      const song = `Panel song ${seeded.tag}`;
      await page.goto(`/admin/works/${seeded.song}`);
      await openGroup(page, "Every performance");
      const list = page.getByRole("list", { name: `Every performance of ${song}` });
      await expect(list.getByRole("link")).toHaveCount(2);
      await expectCleanPage(page);

      // The first show opens with the panel on the song's first row.
      await list.getByRole("link").first().click();
      await expect(page).toHaveURL(new RegExp(`/admin/shows/${seeded.shows[0]}\\?work=${seeded.song}`));
      await expect(panel(page).getByRole("heading", { name: `${song}, row 1, set 1` })).toBeVisible();
      await expect(panel(page)).toContainText("Performance 1 of 2 in this show");
      const nav = panel(page).getByRole("navigation", { name: "Performances of this song" });

      // › skips the other song's row: it goes to the reprise, row 3.
      await nav.getByRole("button", { name: `Next performance: ${song}, row 3, set 1` }).click();
      await expect(panel(page).getByRole("heading", { name: `${song}, row 3, set 1` })).toBeVisible();
      await expectCleanPage(page);

      // At the show's last row of the song, › opens the song's next show, at its row of the song.
      await nav.getByRole("link", { name: /^Next performance: Show / }).click();
      await expect(page).toHaveURL(new RegExp(`/admin/shows/${seeded.shows[1]}\\?work=${seeded.song}`));
      await expect(panel(page).getByRole("heading", { name: `${song}, row 2, set 1` })).toBeVisible();
    });

    test("Previous performance into an earlier show opens that show's last row of the song", async ({ page }) => {
      const seeded = await seedSong();
      const song = `Panel song ${seeded.tag}`;
      await page.goto(`/admin/shows/${seeded.shows[1]}?work=${seeded.song}`);
      await expect(panel(page).getByRole("heading", { name: `${song}, row 2, set 1` })).toBeVisible();
      const nav = panel(page).getByRole("navigation", { name: "Performances of this song" });
      const previous = nav.getByRole("link", { name: /^Previous performance: Show / });
      await waitForHydration(previous);
      await previous.click();
      await expect(page).toHaveURL(new RegExp(`/admin/shows/${seeded.shows[0]}\\?work=${seeded.song}.*row=last`));
      // The earlier show plays the song twice: the panel opens on the reprise, row 3.
      await expect(panel(page).getByRole("heading", { name: `${song}, row 3, set 1` })).toBeVisible();
      await expect(panel(page)).toContainText("Performance 2 of 2 in this show");
    });

    test("a row of another song, picked from the setlist, steps through the setlist, not to other shows", async ({ page }) => {
      const seeded = await seedSong();
      const song = `Panel song ${seeded.tag}`;
      const other = `Other song ${seeded.tag}`;
      await page.goto(`/admin/shows/${seeded.shows[1]}?work=${seeded.song}`);
      await expect(panel(page).getByRole("heading", { name: `${song}, row 2, set 1` })).toBeVisible();
      const details = page.getByRole("button", { name: `Details of ${other}, row 1, set 1`, exact: true });
      await waitForHydration(details);
      await details.click();
      await expect(panel(page).getByRole("heading", { name: `${other}, row 1, set 1` })).toBeVisible();
      await expect(panel(page).getByRole("navigation", { name: "Performances of this song" })).toHaveCount(0);
      const nav = panel(page).getByRole("navigation", { name: "Rows of this setlist" });
      await expect(nav.getByRole("link")).toHaveCount(0);
      await nav.getByRole("button", { name: `Next row: ${song}, row 2, set 1` }).click();
      await expect(panel(page).getByRole("heading", { name: `${song}, row 2, set 1` })).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`/admin/shows/${seeded.shows[1]}\\?`));
    });

    test("a show with no row of the song in the draft still links to the song's other show", async ({ page }) => {
      const seeded = await seedSong();
      const song = `Panel song ${seeded.tag}`;
      await page.goto(`/admin/shows/${seeded.shows[1]}?work=${seeded.song}`);
      await expect(panel(page).getByRole("heading", { name: `${song}, row 2, set 1` })).toBeVisible();
      // Take the song's row off in the draft.
      const songRow = page.getByRole("article", { name: name(song, 2) });
      const more = songRow.getByRole("button", { name: /^More for / });
      await waitForHydration(more);
      await more.click();
      await page.getByRole("menuitem", { name: "Delete" }).click();
      await expect(panel(page)).toContainText("This show has no row of the song now.");
      const previous = panel(page).getByRole("link", { name: /^Previous performance: Show / });
      await expect(previous).toBeVisible();
      await expectCleanPage(page);
      await previous.click();
      await expect(page).toHaveURL(new RegExp(`/admin/shows/${seeded.shows[0]}\\?`));
      await expect(panel(page).getByRole("heading", { name: `${song}, row 3, set 1` })).toBeVisible();
    });
  });
}
