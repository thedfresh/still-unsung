import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { expectCleanPage } from "../support/clean-page";
import { saveFrameDraft } from "../support/record-editor-e2e";

// One smoke test for each editor (HSA-472): it opens, saves one change and shows the result. Each
// waits for what the page shows, never for a fixed time. What the editors save, refuse and switch
// is in `tests/db/place-source-editors.test.ts`. The place's names (order, latest, a name in use) are
// in `place-editor.test.tsx`; the source's Zotero read-only fields and contents are in
// `source-editor.test.tsx`. Invented data only.

async function seedPlace(name: string): Promise<number> {
  const [row] = await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ('PLACE') RETURNING id`);
  await query(`INSERT INTO places (id, "updatedAt") VALUES ($1, now())`, [row.id]);
  const [nameRow] = await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ('PLACE_NAME') RETURNING id`);
  await query(`INSERT INTO place_names (id, "placeId", name, position, "updatedAt") VALUES ($1, $2, $3, 1, now())`, [nameRow.id, row.id, name]);
  return row.id;
}

async function seedSource(title: string): Promise<number> {
  const [row] = await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ('SOURCE') RETURNING id`);
  await query(`INSERT INTO sources (id, key, title, "updatedAt") VALUES ($1, $2, $3, now())`, [row.id, `key-${randomBytes(4).toString("hex")}`, title]);
  return row.id;
}

test.describe("place and source editors", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("the place editor saves a name, and lists the change with an Undo link", async ({ page }) => {
    const name = `Test Hall ${randomBytes(4).toString("hex")}`;
    const id = await seedPlace(name);
    await page.goto(`/admin/places/${id}`);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(name);
    await expectCleanPage(page);

    await page.getByRole("button", { name: "Add a name" }).click();
    await page.getByRole("textbox", { name: "Name 2" }).fill(`${name} Annex`);
    await saveFrameDraft(page);
    await expect(page.getByRole("link", { name: /Undo/ }).first()).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Name 2" })).toHaveValue(`${name} Annex`);
  });

  test("a source with a creator and a content row has no accessibility violation", async ({ page }) => {
    const id = await seedSource(`Test Source ${randomBytes(4).toString("hex")}`);
    await query(`INSERT INTO source_creators ("sourceId", position, name, "creatorType") VALUES ($1, 1, 'Invented Creator', 'author')`, [id]);
    await page.goto(`/admin/sources/${id}`);
    await page.getByRole("button", { name: "Add a content" }).click();
    await expect(page.getByRole("textbox", { name: "Name of creator 1" })).toHaveValue("Invented Creator");
    await expect(page.getByRole("button", { name: "Remove content 1" })).toBeVisible();
    await expectCleanPage(page);
  });

  test("the source editor saves a credit line, and lists the change with an Undo link", async ({ page }) => {
    const id = await seedSource(`Test Source ${randomBytes(4).toString("hex")}`);
    await page.goto(`/admin/sources/${id}`);
    await expectCleanPage(page);

    await page.getByRole("textbox", { name: /^Credit line/ }).fill("Courtesy of the test estate");
    await saveFrameDraft(page);
    await expect(page.getByRole("link", { name: /Undo/ }).first()).toBeVisible();
    await expect(page.getByRole("textbox", { name: /^Credit line/ })).toHaveValue("Courtesy of the test estate");
  });
});
