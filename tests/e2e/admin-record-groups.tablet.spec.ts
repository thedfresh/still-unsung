import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { query } from "../support/auth-fixtures";
import { signInAdminAtSize } from "../support/admin-sizes";
import { expectCleanPage } from "../support/clean-page";
import { waitForHydration } from "../support/hydrated";
import { openGroup, openGroups } from "../support/record-editor-e2e";

// HSA-517: every record page is groups that start as one-line summaries, with labels left of the
// fields. The page never scrolls; the record scrolls once, with no scroll box inside it, so at the
// end of a long record the header and the save bar are still on screen. "Back to <list>" waits
// while the draft has unsaved changes. At the tablet (1080 px) and a desktop. Invented data only.

/** A person with many other names and a long page text: a record longer than any window. */
async function seedLongPerson(): Promise<{ id: number; name: string }> {
  const name = `Invented Long Person ${randomBytes(4).toString("hex")}`;
  const [row] = await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ('PERSON') RETURNING id`);
  const otherNames = Array.from({ length: 30 }, (_, n) => `Invented Other Name ${n + 1}`);
  await query(`INSERT INTO people (id, name, key, "otherNames", "updatedAt") VALUES ($1, $2, $3, $4, now())`, [row.id, name, `key-${randomBytes(4).toString("hex")}`, otherNames]);
  return { id: row.id, name };
}

/** The elements of the page that scroll: their scroll height is more than their height, and their overflow lets them scroll. */
async function scrollers(page: import("@playwright/test").Page): Promise<string[]> {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>("body *"))
      .filter((el) => {
        const style = getComputedStyle(el);
        return /(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1 && style.display !== "none";
      })
      .map((el) => el.id || el.getAttribute("aria-label") || el.tagName),
  );
}

for (const size of [
  { width: 1080, height: 810 },
  { width: 1440, height: 900 },
]) {
  test.describe(`the groups of a record at ${size.width} × ${size.height} (HSA-517)`, () => {
    signInAdminAtSize(size);

    test("the groups start as summaries and open on a click; labels sit left of the fields; the page passes axe", async ({ page }) => {
      const { id, name } = await seedLongPerson();
      await page.goto(`/admin/people/${id}`);
      await expect(page.getByRole("heading", { level: 1 })).toContainText(name);
      await expect(page.getByRole("navigation", { name: "Sections of this record" })).toHaveCount(0);

      const fields = page.getByRole("button", { name: "The person", exact: true });
      await expect(fields).toHaveAttribute("aria-expanded", "false");
      await expect(page.getByText("Names: Invented Other Name 1, Invented Other Name 2, Invented Other Name 3 …")).toBeVisible();
      await expect(page.getByRole("textbox", { name: "Name", exact: true })).toBeHidden();

      await openGroup(page, "The person");
      await openGroup(page, "Other names");
      await expect(page.getByRole("button", { name: "Other names", exact: true })).toHaveAttribute("aria-expanded", "true");
      const box = (await page.getByRole("textbox", { name: "Name", exact: true }).boundingBox())!;
      const label = (await page.locator("label", { hasText: /^Name$/ }).first().boundingBox())!;
      // A fact line: the label is left of its box, on the same line.
      expect(label.x + label.width).toBeLessThanOrEqual(box.x);
      expect(Math.abs(label.y - box.y)).toBeLessThan(box.height);

      await openGroups(page);
      await expectCleanPage(page);
    });

    test("a long record scrolls once to its end, with the header and the save bar still on screen", async ({ page }) => {
      const { id } = await seedLongPerson();
      await page.goto(`/admin/people/${id}`);
      await openGroups(page);
      const record = page.locator("main#record");
      // The record is longer than the window, and it is the one box that scrolls: not the page, not a box inside it.
      expect(await record.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
      expect(await scrollers(page)).toEqual(["record"]);
      await record.evaluate((el) => el.scrollTo(0, el.scrollHeight));
      await expect(page.getByRole("button", { name: "Facts kept elsewhere", exact: true })).toBeInViewport();
      expect(await page.evaluate(() => document.scrollingElement!.scrollTop)).toBe(0);
      await expect(page.locator("[data-record-header]")).toBeInViewport();
      await expect(page.getByRole("heading", { level: 1 })).toBeInViewport();
      await expect(page.getByRole("region", { name: "Unsaved changes" })).toBeInViewport();
    });

    test("Back to the list waits while the draft has unsaved changes, and opens again once they are discarded", async ({ page }) => {
      const { id } = await seedLongPerson();
      await page.goto(`/admin/people/${id}?q=invented`);
      const back = page.getByRole("link", { name: "Back to People" });
      await expect(back).toHaveAttribute("href", `/admin/people?q=invented&at=${id}`);

      await openGroup(page, "The person");
      const first = page.getByRole("textbox", { name: "First name" });
      await waitForHydration(first);
      await first.fill("Invented");
      await expect(back).toHaveAttribute("aria-disabled", "true");
      await expect(back).not.toHaveAttribute("href");
      await back.click({ force: true });
      await expect(page).toHaveURL(new RegExp(`/admin/people/${id}\\?q=invented$`));

      const bar = page.getByRole("region", { name: "Unsaved changes" });
      await bar.getByRole("button", { name: "Discard" }).click();
      await bar.getByRole("button", { name: /^Yes, discard/ }).click();
      await expect(bar.getByText("No unsaved changes")).toBeVisible();
      await page.getByRole("link", { name: "Back to People" }).click();
      await expect(page).toHaveURL(new RegExp(`/admin/people\\?q=invented&at=${id}$`));
    });
  });
}
