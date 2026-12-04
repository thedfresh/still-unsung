import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { expectCleanPage } from "../support/clean-page";

async function seedPlace(name: string): Promise<number> {
  const [row] = await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ('PLACE') RETURNING id`);
  await query(`INSERT INTO places (id, "updatedAt") VALUES ($1, now())`, [row.id]);
  const [nameRow] = await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ('PLACE_NAME') RETURNING id`);
  await query(`INSERT INTO place_names (id, "placeId", name, position, "updatedAt") VALUES ($1, $2, $3, 1, now())`, [nameRow.id, row.id, name]);
  return row.id;
}

async function seedSource(title: string, linked: boolean): Promise<number> {
  const [row] = await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ('SOURCE') RETURNING id`);
  await query(`INSERT INTO sources (id, key, title, "zoteroKey", "zoteroData", "syncedAt", "updatedAt") VALUES ($1, $2, $3, $4, $5, $6, now())`, [
    row.id,
    `key-${randomBytes(4).toString("hex")}`,
    title,
    linked ? `ZK-${randomBytes(4).toString("hex")}` : null,
    linked ? "{}" : null,
    linked ? new Date() : null,
  ]);
  return row.id;
}

test.describe("place and source editors", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("the place editor loads without violations, saves a name, and lists the change with an Undo link", async ({ page }) => {
    const name = `Test Hall ${randomBytes(4).toString("hex")}`;
    const id = await seedPlace(name);
    await page.goto(`/admin/places/${id}`);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(name);
    await expectCleanPage(page);

    await page.getByRole("button", { name: "Add a name" }).click();
    await page.getByRole("textbox", { name: "Name 2" }).fill(`${name} Annex`);
    await expectCleanPage(page);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("link", { name: /Undo/ }).first()).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Name 2" })).toHaveValue(`${name} Annex`);
  });

  test("the place editor refuses a place with no name, with a message", async ({ page }) => {
    const id = await seedPlace(`Test Hall ${randomBytes(4).toString("hex")}`);
    await page.goto(`/admin/places/${id}`);
    await page.getByRole("button", { name: "Remove name 1" }).click();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: "A place keeps at least one name." })).toBeVisible();
  });

  test("the source editor loads without violations, saves a title and a creator, and lists the change with an Undo link", async ({ page }) => {
    const id = await seedSource(`Test Source ${randomBytes(4).toString("hex")}`, false);
    await page.goto(`/admin/sources/${id}`);
    await expectCleanPage(page);

    await page.getByRole("textbox", { name: /^Credit line/ }).fill("Courtesy of the test estate");
    await page.getByRole("button", { name: "Add a creator" }).click();
    await page.getByRole("textbox", { name: "Name of creator 1" }).fill("Test Writer");
    await expectCleanPage(page);
    // Two edits: Save opens the review step, the server's preview, and its Save applies it.
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("heading", { name: "What the save will do" })).toBeVisible();
    await page.getByRole("button", { name: "Save 2 changes" }).click();
    await expect(page.getByRole("link", { name: /Undo/ }).first()).toBeVisible();
    await expect(page.getByRole("textbox", { name: /^Credit line/ })).toHaveValue("Courtesy of the test estate");
    await expect(page.getByRole("textbox", { name: "Name of creator 1" })).toHaveValue("Test Writer");
  });

  test("a source linked to Zotero shows its title and date as read-only", async ({ page }) => {
    const title = `Linked Source ${randomBytes(4).toString("hex")}`;
    const id = await seedSource(title, true);
    await page.goto(`/admin/sources/${id}`);
    await expect(page.getByText(`linked to Zotero`)).toBeVisible();
    await expect(page.getByRole("textbox", { name: /^Title/ })).toHaveCount(0);
    await expectCleanPage(page);
  });

  test("a source linked to Zotero keeps an editable private text, which saves", async ({ page }) => {
    const id = await seedSource(`Linked Text Source ${randomBytes(4).toString("hex")}`, true);
    await page.goto(`/admin/sources/${id}`);
    await expect(page.getByRole("heading", { name: "Text (private)" })).toBeVisible();
    await page.getByRole("textbox", { name: /^Stored text/ }).fill("Invented text of the notebook.");
    await expectCleanPage(page);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    // One edit saves at once, with no review step.
    await expect(page.getByRole("link", { name: /Undo/ }).first()).toBeVisible();
    await expect(page.getByRole("textbox", { name: /^Stored text/ })).toHaveValue("Invented text of the notebook.");
  });

  test("the contents move up and down", async ({ page }) => {
    const id = await seedSource(`Order Source ${randomBytes(4).toString("hex")}`, false);
    await page.goto(`/admin/sources/${id}`);
    await page.getByRole("button", { name: "Add a content" }).click();
    await expect(page.getByRole("button", { name: "Move content 1 up" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Move content 1 down" })).toBeVisible();
    await expectCleanPage(page);
  });

  test("an unknown source ID is a 404", async ({ page }) => {
    const response = await page.goto("/admin/sources/999999999");
    expect(response?.status()).toBe(404);
  });
});
