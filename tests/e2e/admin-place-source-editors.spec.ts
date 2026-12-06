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

  test("the place editor reorders names, marks the latest, saves a name's note, and keeps a name in use", async ({ page }) => {
    const tag = randomBytes(4).toString("hex");
    // A year of its own, so no other test's show shares the date (save rule 5).
    const year = 3000 + (parseInt(tag, 16) % 6000);
    const first = `Test Hall ${tag}`;
    const id = await seedPlace(first);
    const [second] = await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ('PLACE_NAME') RETURNING id`);
    await query(`INSERT INTO place_names (id, "placeId", name, position, "updatedAt") VALUES ($1, $2, $3, 2, now())`, [second.id, id, `${first} Annex`]);
    const [type] = await query<{ id: number }>(`INSERT INTO show_types (name) VALUES ($1) RETURNING id`, [`Concert ${tag}`]);
    const [show] = await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ('SHOW') RETURNING id`);
    await query(`INSERT INTO shows (id, slug, "dateYear", "dateMonth", "dateDay", "showTypeId", "placeId", "placeNameId", "updatedAt") VALUES ($1, $2, $6, 1, 1, $3, $4, $5, now())`, [show.id, `${year}-01-01-${tag}`, type.id, id, second.id, year]);
    await page.goto(`/admin/places/${id}`);
    await expectCleanPage(page);

    // The latest name is marked; a name a show uses has no Remove button and says why.
    await expect(page.getByText("Latest name: the default for new shows.")).toHaveCount(1);
    await expect(page.getByText(`One show uses this name, in ${year}.`)).toBeVisible();
    await expect(page.getByRole("button", { name: "Remove name 2" })).toHaveCount(0);
    await expect(page.getByText(`The name "${first} Annex" cannot be removed: 1 show uses it`)).toBeVisible();
    await expect(page.getByRole("button", { name: "Move name 1 up" })).toBeDisabled();

    await page.getByRole("button", { name: "Move name 2 up" }).click();
    await expect(page.getByRole("textbox", { name: "Name 1" })).toHaveValue(`${first} Annex`);
    await page.getByText("Note and citations of name 1").click();
    await page.getByRole("button", { name: "Add a note to name 1" }).click();
    await page.getByRole("textbox", { name: "Text of note 1" }).fill("Renamed after a sale.");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    // A new latest name moves the place's address, so the review shows it before the save (HSA-310).
    await expect(page.getByText("address", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: /^Save \d+ changes?$/ }).click();
    await expect(page.getByRole("link", { name: /Undo/ }).first()).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Name 1" })).toHaveValue(`${first} Annex`);
    await expect(page.getByText("Note and citations of name 1 (1 note, 0 citations)")).toBeVisible();
  });

  test("the shows list of a place switches ticked shows to another name of the place", async ({ page }) => {
    const tag = randomBytes(4).toString("hex");
    const year = 3000 + (parseInt(tag, 16) % 6000);
    const first = `Test Hall ${tag}`;
    const id = await seedPlace(first);
    const [firstName] = await query<{ id: number }>(`SELECT id FROM place_names WHERE "placeId" = $1`, [id]);
    const [second] = await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ('PLACE_NAME') RETURNING id`);
    await query(`INSERT INTO place_names (id, "placeId", name, position, "updatedAt") VALUES ($1, $2, $3, 2, now())`, [second.id, id, `${first} Annex`]);
    const [type] = await query<{ id: number }>(`INSERT INTO show_types (name) VALUES ($1) RETURNING id`, [`Concert ${tag}`]);
    const [show] = await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ('SHOW') RETURNING id`);
    await query(`INSERT INTO shows (id, slug, "dateYear", "dateMonth", "dateDay", "showTypeId", "placeId", "placeNameId", "updatedAt") VALUES ($1, $2, $6, 1, 1, $3, $4, $5, now())`, [show.id, `${year}-01-01-${tag}`, type.id, id, firstName.id, year]);
    await page.goto(`/admin/places/${id}`);
    await page.getByRole("link", { name: new RegExp(`${first}: 1 show`) }).click();
    await expectCleanPage(page);
    await page.getByRole("checkbox", { name: /Tick show/ }).check();
    await page.getByRole("button", { name: "Switch the ticked shows" }).click();
    await expect(page.getByText("Switched 1 show.")).toBeVisible();
    const [after] = await query<{ placeId: number; placeNameId: number }>(`SELECT "placeId", "placeNameId" FROM shows WHERE id = $1`, [show.id]);
    expect(after).toEqual({ placeId: id, placeNameId: second.id });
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
