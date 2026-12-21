import { randomBytes } from "node:crypto";
import { query } from "../support/auth-fixtures";
import { expect, test } from "../support/e2e";
import { expectCleanPage } from "../support/clean-page";
import { signInAdminAtSize } from "../support/admin-sizes";
import { waitForHydration } from "../support/hydrated";
import type { Page } from "@playwright/test";
import { addSegment, addSet, addSetlist, addShow, entity, row, songWorkKind, testSetType } from "../support/show-builder";
import { chooseFromMenu, openGroup } from "../support/record-editor-e2e";

// HSA-349, HSA-362, HSA-451: the show editor's layout. Since HSA-533 a show is in the record shell:
// the list card on the left holds the show's header and the setlist, and the panel on the right
// holds "About this show" or the selected row, with the save bar at its foot. Each scrolls on its
// own; the window does not scroll. History opens from the ⋯ menu over the panel. Invented data only.

const ROWS = 32;

/** The setlist rows. */
const ROW_ARTICLES = "#record [data-list-header] ~ * article";

async function seedLongShow(longLegacy = false) {
  const tag = randomBytes(4).toString("hex");
  const kind = await songWorkKind();
  const works: number[] = [];
  for (let i = 1; i <= ROWS; i += 1) {
    const id = await entity("WORK");
    await row("works", ["id", "title", "workKindId"], [id, `Layout song ${i} ${tag}`, kind]);
    works.push(id);
  }
  const showId = await addShow({ slug: `layout-${tag}`, year: 1982, month: 5, day: 9 });
  if (longLegacy) {
    const raw = Array.from({ length: 120 }, (_, i) => `Line ${i + 1} of the old entry`).join("\n");
    await query(`UPDATE shows SET "legacyData" = $1 WHERE id = $2`, [JSON.stringify({ rawData: raw }), showId]);
  }
  const setType = await testSetType(tag);
  await addSetlist(showId, setType, works.map((workId) => ({ workId })));
  return { showId, tag };
}

/**
 * A show like a real one (HSA-451): titles of about 40 characters (two titles joined with "/"), segue
 * marks and flag tags, 3 sets of 15 rows, and a lineup of 8. A short invented title never fills a row, so
 * a test with short titles cannot fail.
 */
const REAL_SETS = 3;
const REAL_ROWS_PER_SET = 15;
async function seedRealisticShow() {
  const tag = randomBytes(4).toString("hex");
  const kind = await songWorkKind();
  const showId = await addShow({ slug: `real-${tag}`, year: 1983, month: 6, day: 11 });
  const setType = await testSetType(tag);
  let n = 0;
  for (let s = 1; s <= REAL_SETS; s += 1) {
    const setId = await addSet(showId, setType);
    for (let r = 1; r <= REAL_ROWS_PER_SET; r += 1) {
      n += 1;
      const id = await entity("WORK");
      await row("works", ["id", "title", "workKindId"], [id, `Invented Title ${n} / Another Title ${n}`, kind]);
      // Every third row runs into the next (a segue); every fourth is partial and every fifth spoken (tags).
      await addSegment(setId, String.fromCharCode(96 + r), { workId: id, joins: n % 3 === 0, extent: n % 4 === 0 ? "PARTIAL" : "COMPLETE", delivery: n % 5 === 0 ? "SPOKEN" : null });
    }
  }
  const instrumentId = (await query<{ id: number }>(`INSERT INTO instruments (name, "displayName", position) VALUES ($1, 'Invented guitar', 0) RETURNING id`, [`layout-instrument-${tag}`]))[0].id;
  for (let p = 1; p <= 8; p += 1) {
    const personId = await entity("PERSON");
    await row("people", ["id", "name", "key"], [personId, `Invented Player ${p} ${tag}`, `layout-${tag}-${p}`]);
    const entryId = await entity("LINEUP_ENTRY");
    await row("lineup_entries", ["id", "personId", "showId"], [entryId, personId, showId]);
    await query(`INSERT INTO lineup_instruments ("lineupEntryId", "instrumentId") VALUES ($1, $2)`, [entryId, instrumentId]);
  }
  return { showId, tag, rows: n };
}

/** The list card and the panel of the record shell. */
const listCard = (page: Page) => page.getByRole("region", { name: /^Show: / });
const panel = (page: Page) => page.locator("#record-panel");

/** The list card's own scroll: the block under its header. */
const listScroll = (page: Page) => page.locator("[data-list-header] + div");

/** Each visible control of a row ends inside the row. */
async function expectNoClippedRows(page: Page, count: number) {
  const articles = page.locator(ROW_ARTICLES);
  await expect(articles).toHaveCount(count);
  const bad = await articles.evaluateAll((all) =>
    all.flatMap((article, index) => {
      const box = article.getBoundingClientRect();
      const out: string[] = [];
      for (const part of article.querySelectorAll("button, input, select")) {
        const r = part.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) continue;
        if (r.left < box.left - 0.5 || r.right > box.right + 0.5) out.push(`row ${index + 1}: ${part.getAttribute("aria-label") ?? part.tagName} leaves the row`);
      }
      return out;
    }),
  );
  expect(bad).toEqual([]);
}

/** No sideways scroll in the window, the list card's scroll or the panel's body. */
async function expectNoSidewaysScroll(page: Page) {
  const wide = await page.evaluate(() => {
    const over = (el: Element | null) => (el ? el.scrollWidth - el.clientWidth : 0);
    return [document.documentElement, document.querySelector("[data-list-header] + div"), document.querySelector("#record-panel-body")].map(over);
  });
  for (const extra of wide) expect(extra).toBeLessThanOrEqual(0);
}

/** The window does not scroll. */
async function expectStillWindow(page: Page) {
  const still = await page.evaluate(() => ({ over: document.documentElement.scrollHeight - window.innerHeight, y: window.scrollY }));
  expect(still.over).toBeLessThanOrEqual(0);
  expect(still.y).toBe(0);
}

/** Change the show type of a show that shares its date with a show that has no time: the order rule refuses the save. */
async function makeSaveFail(page: Page, showId: number) {
  const tag = randomBytes(4).toString("hex");
  const [date] = await query<{ dateYear: number; dateMonth: number; dateDay: number }>(`SELECT "dateYear", "dateMonth", "dateDay" FROM shows WHERE id = $1`, [showId]);
  await addShow({ slug: `twin-${tag}`, year: date.dateYear, month: date.dateMonth, day: date.dateDay });
  const typeId = (await query<{ id: number }>(`INSERT INTO show_types (name) VALUES ($1) RETURNING id`, [`Party ${tag}`]))[0].id;
  await page.goto(`/admin/shows/${showId}`);
  await openGroup(page, "When and where");
  // A choice made before the page hydrates is lost: wait until the select is live.
  const type = page.getByRole("region", { name: "When and where", exact: true }).getByRole("combobox", { name: "Show type" });
  await waitForHydration(type);
  await type.selectOption(String(typeId));
  const bar = page.getByRole("region", { name: "Unsaved changes" });
  await expect(bar).toContainText("1 unsaved change");
  await bar.getByRole("button", { name: "Save 1 change" }).click();
  return bar;
}

for (const size of [
  { width: 1180, height: 820 },
  { width: 1440, height: 900 },
]) {
  test.describe(`the show editor at ${size.width} × ${size.height} (HSA-533)`, () => {
    signInAdminAtSize(size);

    test("puts the list card and the panel side by side, each scrolls on its own, and the window does not scroll", async ({ page }) => {
      const seeded = await seedLongShow(true);
      await page.goto(`/admin/shows/${seeded.showId}`);
      const rows = page.getByRole("article", { name: /^Layout song \d+ .*, row \d+, set 1$/ });
      await expect(rows).toHaveCount(ROWS);
      await expectStillWindow(page);
      await expectNoSidewaysScroll(page);

      // The list card on the left, the panel on the right, both inside the window.
      const list = (await listCard(page).boundingBox())!;
      const box = (await panel(page).boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(list.x + list.width - 1);
      expect(box.x + box.width).toBeLessThanOrEqual(size.width);
      await expect(rows.first()).toBeInViewport();

      // Every closed row is one line: all rows have the same height.
      const heights = await rows.evaluateAll((all) => all.map((el) => el.getBoundingClientRect().height));
      for (const height of heights) expect(Math.abs(height - heights[0])).toBeLessThanOrEqual(1);

      // The panel shows About this show; the save bar is at its foot, and the panel's body ends above it.
      await expect(panel(page).getByRole("heading", { level: 2, name: "When and where", exact: true })).toBeVisible();
      const bar = page.getByRole("region", { name: "Unsaved changes" });
      await expect(bar.getByText("No unsaved changes")).toBeInViewport();
      const barBox = (await bar.boundingBox())!;
      expect(barBox.y + barBox.height).toBeLessThanOrEqual(size.height);
      const body = page.locator("#record-panel-body");
      expect(((await body.boundingBox())!).y + ((await body.boundingBox())!).height).toBeLessThanOrEqual(barBox.y + 1);

      // The old site's long entry scrolls inside the panel's body, not the window.
      expect(await body.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
      await expect(page.getByText("Line 120 of the old entry", { exact: false })).toHaveCount(1);

      // The setlist scrolls on its own: the last row comes into view, and the panel's header stays.
      expect(await listScroll(page).evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
      const last = page.getByRole("article", { name: new RegExp(`^Layout song ${ROWS} .*, row ${ROWS}, set 1$`) });
      await last.scrollIntoViewIfNeeded();
      await expect(last).toBeInViewport();
      await expect(panel(page).locator("[data-record-header]")).toBeInViewport();
      await expectStillWindow(page);

      // A mid-list row opens in the panel, and its line stays in view in the list card.
      const mid = `Layout song 16 ${seeded.tag}, row 16, set 1`;
      const details = page.getByRole("button", { name: `Details of ${mid}` });
      await details.scrollIntoViewIfNeeded();
      await waitForHydration(details);
      await details.click();
      await expect(page.locator("#segment-panel").getByRole("heading", { level: 2, name: `Layout song 16 ${seeded.tag}` })).toBeVisible();
      await expect(page.getByRole("combobox", { name: `Title of ${mid}` })).toBeInViewport();
      await expectStillWindow(page);
      // The admin frame's top bar (HSA-526) stays in view.
      await expect(page.getByRole("navigation", { name: "Admin", exact: true })).toBeInViewport();
      await expectCleanPage(page);
    });

    test("keeps every realistic row whole, with no sideways scroll", async ({ page }) => {
      const seeded = await seedRealisticShow();
      await page.goto(`/admin/shows/${seeded.showId}`);
      await expect(page.locator(ROW_ARTICLES)).toHaveCount(seeded.rows);
      await expectStillWindow(page);
      await expectNoSidewaysScroll(page);
      await expectNoClippedRows(page, seeded.rows);
      await expectCleanPage(page);
    });

    test("opens History from the ⋯ menu over the panel, and Escape and Close close it", async ({ page }) => {
      const seeded = await seedLongShow();
      await page.goto(`/admin/shows/${seeded.showId}`);
      await expect(page.locator(ROW_ARTICLES)).toHaveCount(ROWS);
      const button = page.getByRole("button", { name: "More for this show" });
      await waitForHydration(button);
      const drawer = page.getByRole("dialog", { name: "History of the show" });
      await expect(drawer).toBeHidden();

      // The drawer opens over the panel, inside the window, and takes the focus.
      await chooseFromMenu(page, "show", "History");
      await expect(drawer).toBeVisible();
      await expect(drawer.locator(":focus")).toHaveCount(1);
      const box = (await drawer.boundingBox())!;
      const right = (await panel(page).boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(right.x - 1);
      expect(box.x + box.width).toBeLessThanOrEqual(right.x + right.width + 1);
      await expectStillWindow(page);
      await expectCleanPage(page);

      // Escape closes it, and the focus goes back to the ⋯ menu.
      await page.keyboard.press("Escape");
      await expect(drawer).toBeHidden();
      await expect(button).toBeFocused();

      // The Close button closes it too.
      await chooseFromMenu(page, "show", "History");
      await drawer.getByRole("button", { name: /^Close/ }).click();
      await expect(drawer).toBeHidden();
      await expect(button).toBeFocused();
    });

    test("the save bar says the save failed and brings the notices into view", async ({ page }) => {
      const seeded = await seedLongShow();
      const bar = await makeSaveFail(page, seeded.showId);
      const alert = page.getByRole("alert").filter({ hasText: "with the last save" });
      await expect(alert).toContainText("with the last save");
      await alert.getByRole("button", { name: /^Show / }).click();
      const focused = page.locator(":focus");
      await expect(focused).toBeInViewport();
      expect((await focused.innerText()).trim().length).toBeGreaterThan(0);
      const box = (await focused.boundingBox())!;
      const barBox = (await bar.boundingBox())!;
      expect(box.y).toBeLessThan(barBox.y);
    });
  });
}

// HSA-502: at a wide window the record takes the window's width, with no list beside it.
test.describe("the show editor at the full width (HSA-502)", () => {
  signInAdminAtSize({ width: 1800, height: 1000 });

  test("has no list beside it, and takes the window's width", async ({ page }) => {
    const seeded = await seedRealisticShow();
    await page.goto(`/admin/shows/${seeded.showId}`);
    await expect(page.locator(ROW_ARTICLES)).toHaveCount(seeded.rows);
    await expect(page.getByRole("complementary", { name: "List" })).toHaveCount(0);
    // The show's rows can be in the page, hidden, a moment before they take the place of "Loading…".
    await expect(page.locator("#record")).toHaveCount(1);
    const record = (await page.locator("#record").boundingBox())!;
    expect(record.width).toBeGreaterThan(1800 - 80);
    await expectNoSidewaysScroll(page);
    await expectNoClippedRows(page, seeded.rows);
  });
});
