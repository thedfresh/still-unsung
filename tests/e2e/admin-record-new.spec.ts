import { randomBytes } from "node:crypto";
import { expect, test, type Page } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { checkPage, expectCleanHere } from "../support/public-page";

// HSA-401: "+ New song", "+ New person", "+ New band", "+ New place" and "+ New source" on the
// admin list pages. The name or title only, one save through the shared save, then the new
// record's editor. Invented data only; each name carries a random tag.

/** Each list page, its button word, the field it asks for, and how to find the stored record by name. */
const KINDS = [
  { path: "works", word: "song", field: "Title", find: `SELECT id FROM works WHERE title = $1` },
  { path: "people", word: "person", field: "Name", find: `SELECT id FROM people WHERE name = $1` },
  { path: "bands", word: "band", field: "Name", find: `SELECT id FROM bands WHERE name = $1` },
  { path: "places", word: "place", field: "Name", find: `SELECT "placeId" AS id FROM place_names WHERE name = $1` },
  { path: "sources", word: "source", field: "Title", find: `SELECT id FROM sources WHERE title = $1` },
] as const;

type Kind = (typeof KINDS)[number];

/** Open the form on a list page. */
async function openForm(page: Page, kind: Kind) {
  await page.goto(`/admin/${kind.path}`);
  // "+ New" opens the form in the record pane, beside the list (HSA-435).
  await page.getByRole("link", { name: `+ New ${kind.word}` }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/${kind.path}\\?new=1`));
  return page.getByRole("region", { name: `New ${kind.word}` });
}

/** Make a record of the kind through the form; returns its stored ID once the editor opens. */
async function make(page: Page, kind: Kind, name: string): Promise<number> {
  const form = await openForm(page, kind);
  await form.getByRole("textbox", { name: kind.field }).fill(name);
  await form.getByRole("button", { name: `Save the new ${kind.word}` }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/${kind.path}/\\d+$`));
  await expect(page.getByRole("heading", { level: 1, name: `Edit ${name}` })).toBeVisible();
  const [row] = await query<{ id: number }>(kind.find, [name]);
  expect(page.url()).toMatch(new RegExp(`/admin/${kind.path}/${row.id}$`));
  return row.id;
}

test.describe("a new record from its admin list page (HSA-401)", () => {
  test.beforeEach(async ({ context, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "The admin editors run at desktop width; checkPage also checks the phone width.");
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
    // A new song takes the usual work kind.
    await query(`INSERT INTO work_kinds (name, "tickedByDefault") VALUES ('song', true) ON CONFLICT DO NOTHING`);
  });

  for (const kind of KINDS) {
    test(`makes a ${kind.word} with only its ${kind.field.toLowerCase()} and opens its editor`, async ({ page }) => {
      const name = `Invented ${kind.word} ${randomBytes(4).toString("hex")}`;
      await checkPage(page, `/admin/${kind.path}`);
      const form = await openForm(page, kind);
      await expect(form.getByText(`The new ${kind.word} starts public, as every new record does.`)).toBeVisible();
      await expectCleanHere(page, `/admin/${kind.path} with the new-${kind.word} form open`);

      // Nothing typed: the form asks for the name or title and saves nothing.
      await form.getByRole("button", { name: `Save the new ${kind.word}` }).click();
      await expect(form.getByRole("alert")).toContainText(`Give the ${kind.field.toLowerCase()}.`);

      await make(page, kind, name);
      // The list finds the new record by its name.
      await page.goto(`/admin/${kind.path}?q=${encodeURIComponent(name)}${kind.path === "places" ? "&type=all" : ""}`);
      await expect(page.getByRole("link", { name })).toBeVisible();
    });
  }

  test("shows the new record as one change on the Changes page, and Undo there removes it", async ({ page }) => {
    const kind = KINDS[2];
    const name = `Invented band ${randomBytes(4).toString("hex")}`;
    const id = await make(page, kind, name);
    const [change] = await query<{ id: number }>(`SELECT "changesetId" AS id FROM changeset_items WHERE "tableName" = 'bands' AND "recordId" = $1 AND action = 'CREATE'`, [id]);
    expect(await query(`SELECT 1 FROM changeset_items WHERE "changesetId" = $1`, [change.id])).toHaveLength(1);

    await page.goto("/admin/changes");
    // One line says the new band: open it, then its Undo.
    const line = page.locator(`#change-${change.id}`);
    await line.getByText("Added 1 band;").click();
    await line.getByRole("link", { name: `Undo change ${change.id}` }).click();
    await page.getByRole("button", { name: "Confirm undo" }).click();
    await expect.poll(async () => (await query(kind.find, [name])).length).toBe(0);
  });
  // The proxy's 404 for a source now runs through the shared catalogue branch (`entityExists`).
  test("a missing source ID is still a real 404, and a saved source opens", async ({ page }) => {
    const missing = await page.goto("/admin/sources/999999999");
    expect(missing?.status()).toBe(404);
    const kind = KINDS[4];
    const name = `Invented source ${randomBytes(4).toString("hex")}`;
    const id = await make(page, kind, name);
    const found = await page.goto(`/admin/sources/${id}`);
    expect(found?.status()).toBe(200);
  });
});
