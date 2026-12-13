import { randomBytes } from "node:crypto";
import type { Page } from "@playwright/test";
import { query } from "./auth-fixtures";

// What the browser tests of the record editors share.

/** Save the draft of a record in the record frame (HSA-437): one change saves at once, more open the review. */
export async function saveFrameDraft(page: Page) {
  await page.getByRole("button", { name: /^(Save 1 change|Review and save)$/ }).click();
}

/** Open an item of the record frame's ⋯ menu. `noun` is "work" or "person". */
export async function chooseFromMenu(page: Page, noun: string, item: string) {
  await page.getByRole("button", { name: `More for this ${noun}` }).click();
  await page.getByRole("menuitem", { name: item }).click();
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
