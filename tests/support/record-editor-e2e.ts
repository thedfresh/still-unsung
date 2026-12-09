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

/** 1 when the record is in its table, 0 when it is gone. */
export const countRecord = async (table: string, id: number) => (await query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table} WHERE id = $1`, [id]))[0].n;
