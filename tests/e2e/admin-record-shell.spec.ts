import { randomBytes } from "node:crypto";
import type { Page } from "@playwright/test";
import { expect, test } from "../support/e2e";
import { query } from "../support/auth-fixtures";
import { signInAdminAtSize } from "../support/admin-sizes";
import { expectCleanPage } from "../support/clean-page";
import { waitForHydration } from "../support/hydrated";
import { seedBand, seedPlace, seedSource } from "../support/record-editor-e2e";
import { entity, row, songWorkKind } from "../support/show-builder";

// HSA-527: the one record shell of a work, a person, a band, a place and a source. A list card on
// the left (a filled header in the record's colour and the "About this …" row) and a detail panel on
// the right (the name, open cards, the save bar at its foot), side by side with no page-level
// sideways scroll. The panel body is the one scroll. Invented data only.

/** A person with many other names: a record longer than any window. */
async function seedLongPerson(): Promise<{ id: number; name: string }> {
  const name = `Invented Long Person ${randomBytes(4).toString("hex")}`;
  const [person] = await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ('PERSON') RETURNING id`);
  const otherNames = Array.from({ length: 30 }, (_, n) => `Invented Other Name ${n + 1}`);
  await query(`INSERT INTO people (id, name, key, "otherNames", "updatedAt") VALUES ($1, $2, $3, $4, now())`, [person.id, name, `key-${randomBytes(4).toString("hex")}`, otherNames]);
  return { id: person.id, name };
}

async function seedWork(): Promise<number> {
  const id = await entity("WORK");
  await row("works", ["id", "title", "workKindId"], [id, `Invented Shell Song ${randomBytes(4).toString("hex")}`, await songWorkKind()]);
  return id;
}

/** One record of each kind the shell holds, with its address. */
async function seedEach(): Promise<Array<{ kind: string; href: string }>> {
  const tag = randomBytes(4).toString("hex");
  return [
    { kind: "song", href: `/admin/works/${await seedWork()}` },
    { kind: "person", href: `/admin/people/${(await seedLongPerson()).id}` },
    { kind: "band", href: `/admin/bands/${await seedBand(`Invented Shell Band ${tag}`)}` },
    { kind: "place", href: `/admin/places/${await seedPlace(`Invented Shell Place ${tag}`)}` },
    { kind: "source", href: `/admin/sources/${await seedSource(`Invented Shell Source ${tag}`)}` },
  ];
}

/** The elements of the page that scroll: their content is taller than they are, and their overflow lets them scroll. */
async function scrollers(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>("body *"))
      .filter((el) => {
        const style = getComputedStyle(el);
        return /(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1 && style.display !== "none";
      })
      .map((el) => el.id || el.getAttribute("aria-label") || el.tagName),
  );
}

const listCard = (page: Page) => page.locator("[data-list-header]").locator("xpath=..");
const panel = (page: Page) => page.locator("#record-panel");
const headerFill = (page: Page) => page.locator("[data-list-header]").evaluate((el) => getComputedStyle(el).backgroundColor);

for (const size of [
  { width: 1080, height: 810 },
  { width: 1180, height: 820 },
  { width: 1440, height: 900 },
]) {
  test.describe(`the record shell at ${size.width} × ${size.height} (HSA-527)`, () => {
    signInAdminAtSize(size);

    test("a song, person, band, place and source each show the list card and the panel side by side, with no sideways scroll", async ({ page }) => {
      for (const record of await seedEach()) {
        await page.goto(record.href);
        await expect(panel(page).getByRole("heading", { level: 1 })).toBeVisible();
        const list = (await listCard(page).boundingBox())!;
        const detail = (await panel(page).boundingBox())!;
        // Side by side: the panel starts right of the list card, on the same line.
        expect(list.x + list.width, record.kind).toBeLessThanOrEqual(detail.x);
        expect(Math.abs(list.y - detail.y), record.kind).toBeLessThan(2);
        expect(detail.x + detail.width, record.kind).toBeLessThanOrEqual(size.width);
        // 440 px, or 400 px for a person, a band and a place.
        expect(Math.round(list.width), record.kind).toBe(["person", "band", "place"].includes(record.kind) ? 400 : 440);
        expect(await page.evaluate(() => document.scrollingElement!.scrollWidth <= document.scrollingElement!.clientWidth), record.kind).toBe(true);
        // The save bar is the panel's foot.
        await expect(panel(page).getByRole("region", { name: "Unsaved changes" }), record.kind).toBeVisible();
      }
    });
  });
}

for (const size of [
  { width: 1080, height: 810 },
  { width: 1440, height: 900 },
]) {
  test.describe(`the one scroller at ${size.width} × ${size.height} (HSA-527)`, () => {
    signInAdminAtSize(size);

    test("a long record scrolls in the panel body only: no window scroll and no second scrollbar", async ({ page }) => {
      const { id } = await seedLongPerson();
      await page.goto(`/admin/people/${id}`);
      const body = page.locator("#record-panel-body");
      await waitForHydration(body);
      expect(await body.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
      expect(await scrollers(page)).toEqual(["record-panel-body"]);
      expect(await page.evaluate(() => document.scrollingElement!.scrollHeight <= document.scrollingElement!.clientHeight)).toBe(true);
    });
  });
}

test.describe("the save bar and the cards at 1080 × 810 (HSA-527)", () => {
  signInAdminAtSize({ width: 1080, height: 810 });

  test("with the Discard question open, the save bar wraps and its buttons stay inside the panel", async ({ page }) => {
    const { id } = await seedLongPerson();
    await page.goto(`/admin/people/${id}`);
    const first = page.getByRole("textbox", { name: "First name" });
    await waitForHydration(first);
    await first.fill("Invented");
    const bar = panel(page).getByRole("region", { name: "Unsaved changes" });
    await bar.getByRole("button", { name: "Discard" }).click();
    const right = (await panel(page).boundingBox())!;
    for (const name of [/^Save 1 change$|^Review and save$/, /^Keep the draft$/, /^Yes, discard/]) {
      const box = (await bar.getByRole("button", { name }).boundingBox())!;
      expect(box.x + box.width, String(name)).toBeLessThanOrEqual(right.x + right.width);
      expect(box.x, String(name)).toBeGreaterThanOrEqual(right.x);
    }
  });

  test("the last member's ⋯ menu opens past the Members card's edge, every item on top and in view", async ({ page }) => {
    const id = await seedBand(`Invented Shell Band ${randomBytes(4).toString("hex")}`);
    await page.goto(`/admin/bands/${id}`);
    const add = page.getByRole("button", { name: "Add a member" });
    await waitForHydration(add);
    await add.click();
    await add.click();
    // Two new members read alike, so each gets "no. N" (HSA-538).
    await page.getByRole("button", { name: "More for the new member no. 2" }).click();
    const items = page.getByRole("menu").getByRole("menuitem");
    expect(await items.count()).toBeGreaterThan(0);
    for (const item of await items.all()) {
      await item.scrollIntoViewIfNeeded();
      await expect(item).toBeInViewport({ ratio: 1 });
      // The item is the topmost element at its centre: no card edge clips it, and no card covers it.
      expect(
        await item.evaluate((el) => {
          const box = el.getBoundingClientRect();
          const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
          return top !== null && (el === top || el.contains(top));
        }),
      ).toBe(true);
    }
  });
});

test.describe("the record shell's look and behaviour (HSA-527)", () => {
  signInAdminAtSize({ width: 1180, height: 820 });

  test("the list card's header takes Hunter's gold for a song, the band's colour for a band, and sand for the others", async ({ page }) => {
    const records = await seedEach();
    const fills: Record<string, string> = {};
    for (const record of records) {
      await page.goto(record.href);
      fills[record.kind] = await headerFill(page);
    }
    expect(fills.song).toBe("rgb(245, 241, 232)");
    for (const kind of ["person", "place", "source"]) expect(fills[kind], kind).toBe("rgb(241, 235, 224)");
    await page.goto(records.find((r) => r.kind === "band")!.href);
    // The band's theme class is on the list card, so its header reads the band's own tint.
    await expect(listCard(page)).toHaveClass(/\bband-[a-z-]+/);
    expect(fills.band).not.toBe("rgb(241, 235, 224)");
  });

  test("About this person is the selected row while the panel shows the person's facts, each label sits above its field, and the page passes axe", async ({ page }) => {
    const { id, name } = await seedLongPerson();
    await page.goto(`/admin/people/${id}`);
    await expect(panel(page).getByRole("heading", { level: 1 })).toContainText(name);
    await expect(panel(page).getByText("About this person", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: /^About this person/ })).toHaveAttribute("aria-current", "page");
    // No closed group and no one-line summary: the fields show at once.
    await expect(page.locator("[data-record-group]")).toHaveCount(0);
    const box = (await page.getByRole("textbox", { name: "Name", exact: true }).boundingBox())!;
    const label = (await page.locator("label", { hasText: /^Name/ }).first().boundingBox())!;
    expect(label.y + 4).toBeLessThan(box.y);
    await expectCleanPage(page);
  });

  test("a long record scrolls in the panel only, with the panel's header and the save bar still on screen", async ({ page }) => {
    const { id } = await seedLongPerson();
    await page.goto(`/admin/people/${id}`);
    const body = page.locator("#record-panel-body");
    await waitForHydration(body);
    expect(await body.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
    await body.evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await expect(page.getByRole("heading", { level: 2, name: "Facts kept elsewhere" })).toBeInViewport();
    expect(await page.evaluate(() => document.scrollingElement!.scrollTop)).toBe(0);
    await expect(page.locator("[data-record-header]")).toBeInViewport();
    await expect(page.getByRole("region", { name: "Unsaved changes" })).toBeInViewport();
  });

  test("an edit turns the save bar's words green with the count; Back to the list waits until Discard", async ({ page }) => {
    const { id } = await seedLongPerson();
    await page.goto(`/admin/people/${id}?q=invented`);
    const back = page.getByRole("link", { name: "Back to People" });
    await expect(back).toHaveAttribute("href", `/admin/people?q=invented&at=${id}`);

    const first = page.getByRole("textbox", { name: "First name" });
    await waitForHydration(first);
    await first.fill("Invented");
    const bar = panel(page).getByRole("region", { name: "Unsaved changes" });
    const words = bar.getByText(/^1\s*unsaved\s*change$/);
    await expect(words).toBeVisible();
    expect(await words.evaluate((el) => getComputedStyle(el).color)).toBe("rgb(30, 107, 52)");
    await expect(back).toHaveAttribute("aria-disabled", "true");
    await expect(back).not.toHaveAttribute("href");

    await bar.getByRole("button", { name: "Discard" }).click();
    await bar.getByRole("button", { name: /^Yes, discard/ }).click();
    await expect(bar.getByText("No unsaved changes")).toBeVisible();
    await page.getByRole("link", { name: "Back to People" }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/people\\?q=invented&at=${id}$`));
  });
});
