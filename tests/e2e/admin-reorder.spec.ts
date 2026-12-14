import { randomBytes } from "node:crypto";
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "../support/e2e";
import { query } from "../support/auth-fixtures";
import { signInAdminAtSize } from "../support/admin-sizes";
import { waitForHydration } from "../support/hydrated";
import { seedBookText } from "../support/lyric-work-seed";
import { openGroups, seedPlace } from "../support/record-editor-e2e";
import { addSegment, addSet, addShow, entity, freeDate, row, songWorkKind, testSetType } from "../support/show-builder";

// HSA-528: every ordered list moves a row by ↑ ↓ or by its handle, by touch too, and every
// changed row turns green with a dot until it is saved or discarded. Invented data only.

/** A place with three names, in order. */
async function seedPlaceNames() {
  const tag = randomBytes(4).toString("hex");
  const names = [`Invented Hall ${tag}`, `Invented Arena ${tag}`, `Invented Dome ${tag}`];
  const id = await seedPlace(names[0]);
  for (const [i, name] of names.slice(1).entries()) {
    await query(`INSERT INTO place_names (id, "placeId", name, position, "updatedAt") VALUES ($1, $2, $3, $4, now())`, [await entity("PLACE_NAME"), id, name, i + 2]);
  }
  return { id, names };
}

/** A show with one set of three invented songs. */
async function seedSetlist() {
  const tag = randomBytes(4).toString("hex");
  const kind = await songWorkKind();
  const showId = await addShow({ slug: `reorder-${tag}`, ...(await freeDate()) });
  const setId = await addSet(showId, await testSetType(tag));
  const titles: string[] = [];
  for (const [i, sortKey] of ["a", "b", "c"].entries()) {
    const title = `Reorder song ${i + 1} ${tag}`;
    const work = await entity("WORK");
    await row("works", ["id", "title", "workKindId"], [work, title, kind]);
    await addSegment(setId, sortKey, { workId: work });
    titles.push(title);
  }
  return { showId, titles };
}

/** The save bar's count: 0 for "No unsaved changes". */
async function unsavedCount(page: Page): Promise<number> {
  const line = page.getByRole("region", { name: "Unsaved changes" }).getByText(/^(\d+|No|Some) unsaved changes?$/);
  const count = /^(\d+|No|Some)/.exec(((await line.textContent()) ?? "").trim())?.[1];
  return count === "No" ? 0 : count === "Some" || count === undefined ? NaN : Number(count);
}

/** Wait until the save bar counts more than `before`. */
async function countRises(page: Page, before: number) {
  await expect.poll(() => unsavedCount(page)).toBeGreaterThan(before);
}

/** Discard the draft from the save bar: the bar asks once. */
async function discard(page: Page) {
  const bar = page.getByRole("region", { name: "Unsaved changes" });
  await bar.getByRole("button", { name: "Discard", exact: true }).click();
  await bar.getByRole("button", { name: /^Yes, discard/ }).click();
  await expect(bar).toContainText("No unsaved changes");
}

/**
 * A drag by touch with pointer events (HSA-528): press on the handle, move over the top of the
 * target row, check the gold line, then lift.
 */
async function touchDrag(page: Page, handle: Locator, target: Locator) {
  await waitForHydration(handle);
  const from = (await handle.boundingBox())!;
  const to = (await target.boundingBox())!;
  const at = (y: number) => ({ pointerId: 11, pointerType: "touch", isPrimary: true, button: 0, buttons: 1, clientX: from.x + from.width / 2, clientY: y });
  await handle.dispatchEvent("pointerdown", at(from.y + from.height / 2));
  await handle.dispatchEvent("pointermove", at(to.y + 4));
  await expect(page.getByTestId("drop-line")).toBeVisible();
  await handle.dispatchEvent("pointerup", at(to.y + 4));
  await expect(page.getByTestId("drop-line")).toHaveCount(0);
}

const changed = (item: Locator) => expect(item).toHaveAttribute("data-change", /^(moved|changed|new)$/);

for (const size of [
  { width: 1180, height: 820 },
  { width: 1440, height: 900 },
]) {
  test.describe(`reordering at ${size.width} × ${size.height} (HSA-528)`, () => {
    signInAdminAtSize(size);

    test("a place's names move by ↑ and by a touch drag; the moved rows turn green and count; Discard clears them", async ({ page }) => {
      const { id, names } = await seedPlaceNames();
      await page.goto(`/admin/places/${id}`);
      await openGroups(page);
      const list = page.getByRole("list", { name: "Names" });
      const items = list.locator(":scope > li");
      await expect(items).toHaveCount(3);
      await expect(list.locator("li[data-change]")).toHaveCount(0);
      expect(await unsavedCount(page)).toBe(0);

      // ↑ on the last name: it swaps with name 2. Both rows turn green with a dot and its word.
      const up = page.getByRole("button", { name: "Move up name 3" });
      await waitForHydration(up);
      const box = (await up.boundingBox())!;
      expect(Math.round(box.width)).toBe(44);
      expect(Math.round(box.height)).toBe(40);
      await up.click();
      await expect(page.getByRole("textbox", { name: "Name 2" })).toHaveValue(names[2]);
      await changed(items.nth(1));
      await changed(items.nth(2));
      await expect(items.nth(1)).toContainText("moved");
      await expect(items.nth(0)).not.toHaveAttribute("data-change");
      await countRises(page, 0);

      await discard(page);
      await expect(list.locator("li[data-change]")).toHaveCount(0);
      await expect(page.getByRole("textbox", { name: "Name 3" })).toHaveValue(names[2]);

      // A touch drag of name 3 to the top, with the gold line while it moves.
      await touchDrag(page, page.getByRole("img", { name: "Drag name 3" }), items.nth(0));
      await expect(page.getByRole("textbox", { name: "Name 1" })).toHaveValue(names[2]);
      await expect(list.locator("li[data-change]")).toHaveCount(3);
      await countRises(page, 0);
      await discard(page);
      await expect(list.locator("li[data-change]")).toHaveCount(0);
    });

    test("a song's passages, in the version's sung order, move by ↑ and turn green", async ({ page }) => {
      const work = await seedBookText();
      await page.goto(`/admin/works/${work.workId}/lyrics`);
      const words = (n: number) => page.getByRole("textbox", { name: new RegExp(`^Words of (.*, )?part ${n} of `) });
      await expect(words(2)).toHaveValue("line one of verse 2");
      const list = page.getByRole("list", { name: /^Places of / });
      const up = list.getByRole("button", { name: /^Move up (.*, )?part 2 of / });
      await waitForHydration(up);
      const before = await unsavedCount(page);
      await up.click();
      await expect(words(1)).toHaveValue("line one of verse 2");
      await changed(list.locator(":scope > li").nth(0));
      await changed(list.locator(":scope > li").nth(1));
      await expect(list.locator(":scope > li").nth(2)).not.toHaveAttribute("data-change");
      await countRises(page, before);
    });

    test("a show's setlist rows move by ↑ and by a touch drag, turn green and count; Discard clears them", async ({ page }) => {
      const { showId, titles } = await seedSetlist();
      await page.goto(`/admin/shows/${showId}`);
      const article = (title: string) => page.getByRole("article", { name: new RegExp(`^${title}, row \\d, set 1$`) });
      const rows = page.locator("article[data-drop-key]");
      await expect(rows).toHaveCount(3);
      expect(await unsavedCount(page)).toBe(0);

      // Every row shows its handle and ↑ ↓, selected or not.
      for (const title of titles) {
        await expect(article(title).getByTestId("drag-handle")).toBeVisible();
        await expect(article(title).getByRole("button", { name: /^Move down / })).toBeVisible();
      }
      const up = article(titles[1]).getByRole("button", { name: /^Move up / });
      await waitForHydration(up);
      await up.click();
      await expect(rows.nth(0)).toHaveAccessibleName(new RegExp(`^${titles[1]}, row 1`));
      await changed(article(titles[1]));
      await expect(article(titles[2])).not.toHaveAttribute("data-change");
      await countRises(page, 0);
      await discard(page);
      await expect(page.locator("article[data-change]")).toHaveCount(0);

      // A touch drag of the last row to the top, with the gold line while it moves.
      await touchDrag(page, article(titles[2]).getByTestId("drag-handle"), article(titles[0]));
      await expect(rows.nth(0)).toHaveAccessibleName(new RegExp(`^${titles[2]}, row 1`));
      await changed(article(titles[2]));
      await countRises(page, 0);
      await discard(page);
      await expect(page.locator("article[data-change]")).toHaveCount(0);
    });
  });
}
