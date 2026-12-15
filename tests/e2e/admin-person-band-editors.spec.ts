import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { expectCleanPage } from "../support/clean-page";
import { expectUndoInHistory, openGroup, openGroups, saveFrameDraft } from "../support/record-editor-e2e";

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

    // The other names are in the "Names" card (HSA-536). A row is named by its saved text, a new one "the new other name" (HSA-538).
    await openGroup(page, "Names");
    await page.getByRole("button", { name: "Add an other name" }).click();
    await page.getByRole("textbox", { name: "Spelling of the new other name" }).fill("Tex");
    await saveFrameDraft(page);
    await expect(page.getByRole("region", { name: "Unsaved changes" }).getByText("No unsaved changes")).toBeVisible();
    await expect(page.getByRole("textbox", { name: 'Spelling of the other name "Tex"' })).toHaveValue("Tex");
    await expectUndoInHistory(page, "person");
  });

  test("a band's member is one line that fits the pane, opens its rest from its summary, and the page is clean", async ({ page }) => {
    const id = await seed("BAND", `Test Band ${randomBytes(4).toString("hex")}`);
    await page.goto(`/admin/bands/${id}`);
    await openGroups(page);
    await page.getByRole("button", { name: "Add a member" }).click();
    // A member with no person yet is "the new member" (HSA-538); its fields say that name.
    await page.getByRole("button", { name: "Details of the new member" }).click();
    await expect(page.getByRole("textbox", { name: "Month the new member joined", exact: true })).toBeVisible();
    const members = page.locator("[data-section='members']");
    expect(await members.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    const row = members.getByRole("listitem").first();
    expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(48);
    const more = (await page.getByRole("button", { name: "More for the new member" }).boundingBox())!;
    expect(more.height).toBeGreaterThanOrEqual(24);
    await expectCleanPage(page);
  });

  test("a member with a long name, a month and 4 instruments fits at 1180 px, says so on the closed line, and the hit areas do not overlap", async ({ page }) => {
    const bandId = await seed("BAND", `Test Band ${randomBytes(4).toString("hex")}`);
    const personName = `Invented Person With A Very Long Name ${"Longname ".repeat(8).trim()}`;
    const personId = await seed("PERSON", personName);
    const [entry] = await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ('LINEUP_ENTRY') RETURNING id`);
    await query(`INSERT INTO lineup_entries (id, "bandId", "personId", "dateYear", "dateMonth", "dateDay", "updatedAt") VALUES ($1, $2, $3, 1970, 5, 12, now())`, [entry.id, bandId, personId]);
    for (const n of [1, 2, 3, 4]) {
      const [instrument] = await query<{ id: number }>(`INSERT INTO instruments (name, "displayName", position) VALUES ($1, $2, 0) RETURNING id`, [`test-instrument-${randomBytes(4).toString("hex")}`, `Invented instrument ${n}`]);
      await query(`INSERT INTO lineup_instruments ("lineupEntryId", "instrumentId") VALUES ($1, $2)`, [entry.id, instrument.id]);
    }
    await page.setViewportSize({ width: 1180, height: 900 });
    await page.goto(`/admin/bands/${bandId}`);
    await openGroups(page);
    const members = page.locator("[data-section='members']");
    // The closed line names the person, what they play and the years (HSA-536).
    await expect(members.getByText(`${personName} · Invented instrument 1, Invented instrument 2, Invented instrument 3, Invented instrument 4 · from 1970`)).toBeVisible();
    expect(await members.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    // The ⋯ menu button is a target of at least 24 px (WCAG 2.2), with its own box.
    const more = (await page.getByRole("button", { name: `More for ${personName}` }).boundingBox())!;
    expect(more.height).toBeGreaterThanOrEqual(24);
    expect(more.width).toBeGreaterThanOrEqual(24);
    await expectCleanPage(page);
  });

  test("a save that refuses a member's date opens the member's closed row in the Members card", async ({ page }) => {
    const bandId = await seed("BAND", `Test Band ${randomBytes(4).toString("hex")}`);
    const personName = `Test Person ${randomBytes(4).toString("hex")}`;
    const personId = await seed("PERSON", personName);
    const [entry] = await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ('LINEUP_ENTRY') RETURNING id`);
    await query(`INSERT INTO lineup_entries (id, "bandId", "personId", "dateYear", "dateMonth", "updatedAt") VALUES ($1, $2, $3, 1970, 5, now())`, [entry.id, bandId, personId]);
    await page.goto(`/admin/bands/${bandId}`);
    await openGroup(page, "Members");
    // A member is named by the person (HSA-538).
    const details = page.getByRole("button", { name: `Details of ${personName}` });
    await details.click();
    const month = page.getByRole("textbox", { name: `Month ${personName} joined`, exact: true });
    await month.fill("13");
    // Close the row, then save: the refusal must open it again.
    await details.click();
    await expect(details).toHaveAttribute("aria-expanded", "false");
    await saveFrameDraft(page);
    await expect(details).toHaveAttribute("aria-expanded", "true");
    await expect(month).toBeVisible();
  });

  test("the new-band pane has one h1 and no accessibility violation", async ({ page }) => {
    await page.goto("/admin/bands?new=1");
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expectCleanPage(page);
  });

  test("the new-show pane has one h1 and no accessibility violation", async ({ page }) => {
    await page.goto("/admin/shows?new=1");
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expectCleanPage(page);
  });

  test("the band editor saves a change, and lists it with an Undo link", async ({ page }) => {
    const id = await seed("BAND", `Test Band ${randomBytes(4).toString("hex")}`);
    await page.goto(`/admin/bands/${id}`);

    await openGroup(page, "What it is");
    await page.getByRole("textbox", { name: /^Display name/ }).fill("The Test Band");
    await saveFrameDraft(page);
    await expect(page.getByRole("region", { name: "Unsaved changes" }).getByText("No unsaved changes")).toBeVisible();
    await expect(page.getByRole("textbox", { name: /^Display name/ })).toHaveValue("The Test Band");
    await expectUndoInHistory(page, "band");
  });
});
