import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { expectCleanPage } from "../support/clean-page";
import { saveFrameDraft } from "../support/record-editor-e2e";

// One smoke test for each editor (HSA-472): it opens, saves one change and shows the result. What the
// editors save, refuse and count is in `tests/db/person-band-editors.test.ts` and
// `src/lib/bands/band-edits.test.ts`. The band's members and checks are in `band-editor.test.tsx`.
// Invented data only.

async function seed(kind: "PERSON" | "BAND", name: string): Promise<number> {
  const [row] = await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ($1::"EntityKind") RETURNING id`, [kind]);
  if (kind === "PERSON") await query(`INSERT INTO people (id, name, key, "updatedAt") VALUES ($1, $2, $3, now())`, [row.id, name, `key-${randomBytes(4).toString("hex")}`]);
  else await query(`INSERT INTO bands (id, name, "updatedAt") VALUES ($1, $2, now())`, [row.id, name]);
  return row.id;
}

test.describe("person and band editors", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("the person editor saves a change, and lists it with an Undo link", async ({ page }) => {
    const name = `Test Person ${randomBytes(4).toString("hex")}`;
    const id = await seed("PERSON", name);
    await page.goto(`/admin/people/${id}`);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(name);

    await page.getByRole("button", { name: "Add an other name" }).click();
    await page.getByRole("textbox", { name: "Other name 1" }).fill("Tex");
    await saveFrameDraft(page);
    await expect(page.getByRole("link", { name: /Undo/ }).first()).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Other name 1" })).toHaveValue("Tex");
  });

  test("a band's member is one line that fits the pane, opens its rest from the ⋯, and the page is clean", async ({ page }) => {
    const id = await seed("BAND", `Test Band ${randomBytes(4).toString("hex")}`);
    await page.goto(`/admin/bands/${id}`);
    await page.getByRole("button", { name: "Add a member" }).click();
    await page.getByRole("button", { name: "More for member 1" }).click();
    await expect(page.getByRole("textbox", { name: "Month of member 1", exact: true })).toBeVisible();
    const members = page.locator("#members").locator("xpath=ancestor::section");
    expect(await members.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    const row = members.getByRole("listitem").first();
    expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(48);
    const remove = (await page.getByRole("button", { name: "Remove member 1" }).boundingBox())!;
    expect(remove.height).toBeGreaterThanOrEqual(24);
    await expectCleanPage(page);
  });

  test("the band editor saves a change, and lists it with an Undo link", async ({ page }) => {
    const id = await seed("BAND", `Test Band ${randomBytes(4).toString("hex")}`);
    await page.goto(`/admin/bands/${id}`);

    await page.getByRole("textbox", { name: /^Display name/ }).fill("The Test Band");
    await saveFrameDraft(page);
    await expect(page.getByRole("link", { name: /Undo/ }).first()).toBeVisible();
    await expect(page.getByRole("textbox", { name: /^Display name/ })).toHaveValue("The Test Band");
  });
});
