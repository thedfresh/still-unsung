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

/**
 * One move is one change (HSA-528 review): exactly one row of `rows` is marked, with "moved", and
 * the save bar reads "1 unsaved change", though the save renumbers the rows around it.
 */
async function oneMove(page: Page, rows: Locator, moved: Locator) {
  await expect(rows.and(page.locator("[data-change]"))).toHaveCount(1);
  await expect(moved).toHaveAttribute("data-change", "moved");
  await expect(moved).toContainText("moved");
  await expect(page.getByRole("region", { name: "Unsaved changes" }).getByText("1 unsaved change", { exact: true })).toBeVisible();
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

for (const size of [
  { width: 1180, height: 820 },
  { width: 1440, height: 900 },
]) {
  test.describe(`reordering at ${size.width} × ${size.height} (HSA-528)`, () => {
    signInAdminAtSize(size);

    test("a place's names move by ↑ and by a touch drag; only the moved row turns green and counts one; Discard clears it", async ({ page }) => {
      const { id, names } = await seedPlaceNames();
      await page.goto(`/admin/places/${id}`);
      await openGroups(page);
      const list = page.getByRole("list", { name: "Names" });
      const items = list.locator(":scope > li");
      await expect(items).toHaveCount(3);
      await expect(list.locator("li[data-change]")).toHaveCount(0);
      expect(await unsavedCount(page)).toBe(0);

      // A name is called by its saved spelling (HSA-538). The box at a place in the list shows the name there.
      const last = `the name "${names[2]}"`;
      const spellingAt = (n: number) => items.nth(n).getByRole("textbox", { name: /^Spelling of / });

      // ↑ on the last name: it swaps with the second. Only the name moved turns green, with a dot and "moved".
      const up = page.getByRole("button", { name: `Move up ${last}` });
      await waitForHydration(up);
      const box = (await up.boundingBox())!;
      expect(Math.round(box.width)).toBe(44);
      expect(Math.round(box.height)).toBe(40);
      await up.click();
      await expect(spellingAt(1)).toHaveValue(names[2]);
      await oneMove(page, items, items.nth(1));

      await discard(page);
      await expect(list.locator("li[data-change]")).toHaveCount(0);
      await expect(spellingAt(2)).toHaveValue(names[2]);

      // A touch drag of the last name to the top, with the gold line while it moves.
      await touchDrag(page, page.getByRole("img", { name: `Drag ${last}` }), items.nth(0));
      await expect(spellingAt(0)).toHaveValue(names[2]);
      await oneMove(page, items, items.nth(0));
      await discard(page);
      await expect(list.locator("li[data-change]")).toHaveCount(0);
    });

    test("a song's passages, in the version's sung order, move by ↑ and turn green", async ({ page }) => {
      const work = await seedBookText();
      await page.goto(`/admin/works/${work.workId}/lyrics`);
      const words = (n: number) => page.getByRole("textbox", { name: new RegExp(`^Words of (.*, )?part ${n} of `) });
      await expect(words(2)).toHaveValue("line one of verse 2");
      // The version's parts are a list in the list card (HSA-540).
      const list = page.getByRole("list", { name: /^Passages of Book text$/ });
      const up = list.getByRole("button", { name: /^Move up (.*, )?part 2 of / });
      await waitForHydration(up);
      expect(await unsavedCount(page)).toBe(0);
      await up.click();
      await expect(words(1)).toHaveValue("line one of verse 2");
      const places = list.locator(":scope > li");
      await oneMove(page, places, places.nth(0));
    });

    test("a show's setlist rows move by ↑ and by a touch drag, turn green and count; Discard clears them", async ({ page }) => {
      const { showId, titles } = await seedSetlist();
      await page.goto(`/admin/shows/${showId}`);
      const article = (title: string) => page.getByRole("article", { name: new RegExp(`^${title}, row \\d, set 1$`) });
      const rows = page.locator("article[data-drop-key]");
      await expect(rows).toHaveCount(3);
      expect(await unsavedCount(page)).toBe(0);

      // Every row shows its handle; only the selected row shows ↑ ↓ (HSA-533).
      for (const title of titles) await expect(article(title).getByTestId("drag-handle")).toBeVisible();
      await expect(rows.getByRole("button", { name: /^Move down / })).toHaveCount(0);
      const open = article(titles[1]).getByRole("button", { name: /^Details of / });
      await waitForHydration(open);
      await open.click();
      const up = article(titles[1]).getByRole("button", { name: /^Move up / });
      await waitForHydration(up);
      await up.click();
      await expect(rows.nth(0)).toHaveAccessibleName(new RegExp(`^${titles[1]}, row 1`));
      await oneMove(page, rows, article(titles[1]));
      // At the top its ↑ is disabled: the focus goes to its ↓, not to the page.
      await expect(article(titles[1]).getByRole("button", { name: /^Move down / })).toBeFocused();
      await discard(page);
      await expect(page.locator("article[data-change]")).toHaveCount(0);

      // A touch drag of the last row to the top, with the gold line while it moves.
      await touchDrag(page, article(titles[2]).getByTestId("drag-handle"), article(titles[0]));
      await expect(rows.nth(0)).toHaveAccessibleName(new RegExp(`^${titles[2]}, row 1`));
      await oneMove(page, rows, article(titles[2]));
      await discard(page);
      await expect(page.locator("article[data-change]")).toHaveCount(0);
    });
  });
}
