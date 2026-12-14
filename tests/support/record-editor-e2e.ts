import { randomBytes } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { query } from "./auth-fixtures";
import { waitForHydration } from "./hydrated";

// What the browser tests of the record editors share.

/** Save the draft of a record in the record frame (HSA-437): one change saves at once, more open the review. */
export async function saveFrameDraft(page: Page) {
  await page.getByRole("button", { name: /^(Save 1 change|Review and save)$/ }).click();
}

/** The heading buttons of the show editor's groups that are closed (HSA-517). */
const closedGroups = (page: Page) => page.locator("[data-record-group] h2 > button[aria-expanded='false']");

/**
 * Make every part of a record page ready to use. The show editor's groups start closed, as
 * one-line summaries (HSA-517): each opens. The other record pages have open cards (HSA-527):
 * nothing opens. A click or a fill before hydration is lost, so the first part is hydrated first.
 */
export async function openGroups(page: Page) {
  const first = page.locator("[data-record-group] h2 > button, [data-card] h2").first();
  await waitForHydration(first);
  for (let left = await closedGroups(page).count(); left > 0; left = await closedGroups(page).count()) {
    await closedGroups(page).first().click();
  }
}

/** Open one group of the show editor by its title, when it is closed. An open card (HSA-527) of that title is only waited for. */
export async function openGroup(page: Page, title: string) {
  // The button's name is the title alone: its ▸ is hidden from the name.
  const button = page.locator("[data-record-group] h2").getByRole("button", { name: title, exact: true });
  const card = page.locator("[data-card]").getByRole("heading", { level: 2, name: title, exact: true });
  await waitForHydration(button.or(card).first());
  if ((await button.count()) > 0 && (await button.getAttribute("aria-expanded")) === "false") await button.click();
}

/** Open an item of the record frame's ⋯ menu. `noun` is "work" or "person". */
export async function chooseFromMenu(page: Page, noun: string, item: string) {
  await page.getByRole("button", { name: `More for this ${noun}` }).click();
  await page.getByRole("menuitem", { name: item }).click();
}

/** The saved change is in the record's History, with an Undo link: History opens from the ⋯ menu (HSA-517). */
export async function expectUndoInHistory(page: Page, noun: string) {
  await chooseFromMenu(page, noun, "History");
  const history = page.getByRole("dialog", { name: `History of this ${noun}` });
  await expect(history.getByRole("link", { name: /Undo/ }).first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(history).toBeHidden();
}

/** A source with a title, for the editors that cite or edit one. */
export async function seedSource(title: string): Promise<number> {
  const [row] = await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ('SOURCE') RETURNING id`);
  await query(`INSERT INTO sources (id, key, title, "updatedAt") VALUES ($1, $2, $3, now())`, [row.id, `key-${randomBytes(4).toString("hex")}`, title]);
  return row.id;
}

/** A band with a name. */
export async function seedBand(name: string): Promise<number> {
  const [row] = await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ('BAND') RETURNING id`);
  await query(`INSERT INTO bands (id, name, "updatedAt") VALUES ($1, $2, now())`, [row.id, name]);
  return row.id;
}

/** A place with one name. */
export async function seedPlace(name: string): Promise<number> {
  const [row] = await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ('PLACE') RETURNING id`);
  await query(`INSERT INTO places (id, "updatedAt") VALUES ($1, now())`, [row.id]);
  const [nameRow] = await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ('PLACE_NAME') RETURNING id`);
  await query(`INSERT INTO place_names (id, "placeId", name, position, "updatedAt") VALUES ($1, $2, $3, 1, now())`, [nameRow.id, row.id, name]);
  return row.id;
}

/** 1 when the record is in its table, 0 when it is gone. */
export const countRecord = async (table: string, id: number) => (await query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table} WHERE id = $1`, [id]))[0].n;
