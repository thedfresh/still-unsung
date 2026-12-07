import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { saveFrameDraft } from "../support/record-editor-e2e";
import { seedShowForReview } from "../support/show-review-seed";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

test.describe("work editor", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("loads without violations, saves a change, and lists it with an Undo link", async ({ page }) => {
    const seeded = await seedShowForReview();
    const [work] = await query<{ id: number }>(`SELECT id FROM works WHERE title = $1`, [seeded.workTitle]);
    await page.goto(`/admin/works/${work.id}`);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(seeded.workTitle);
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

    const pageText = page.getByRole("textbox", { name: /^Page text/ });
    await pageText.fill("A note for readers.");
    await saveFrameDraft(page);
    await expect(page.getByRole("link", { name: /Undo/ }).first()).toBeVisible();
    await expect(pageText).toHaveValue("A note for readers.");
  });

  test("makes a new person in a credit, with a key from the name, in the same save (HSA-326)", async ({ page }) => {
    const seeded = await seedShowForReview();
    const [work] = await query<{ id: number }>(`SELECT id FROM works WHERE title = $1`, [seeded.workTitle]);
    const name = `Credit Newcomer ${seeded.workTitle.replace(/\W+/g, "").slice(-6)}${Date.now() % 100000}`;
    await query(`INSERT INTO credit_roles (name) VALUES ($1) ON CONFLICT DO NOTHING`, [`words-326-${Date.now()}`]);
    await page.goto(`/admin/works/${work.id}`);
    await page.getByRole("button", { name: "Add a credit" }).click();
    await page.getByRole("button", { name: "Find person of credit 1" }).click();
    await page.getByRole("combobox", { name: "Search person of credit 1 by name" }).fill(name);
    await page.getByRole("option", { name: `+ new person: ${name}` }).click();
    await expect(page.getByText(`${name} (new person)`)).toBeVisible();
    await saveFrameDraft(page);
    // The review lists the new person and the credit as two parts of one change.
    await page.getByRole("button", { name: "Save 2 changes" }).click();
    // After the save the credit links to the stored person.
    await expect(page.getByRole("link", { name })).toBeVisible();
    const [person] = await query<{ id: number; key: string }>(`SELECT id, key FROM people WHERE name = $1`, [name]);
    expect(person.key).toBe(name.toLowerCase().replace(/\W+/g, "-"));
    expect(await query(`SELECT 1 FROM credits WHERE "workId" = $1 AND "personId" = $2`, [work.id, person.id])).toHaveLength(1);
  });

  test("adds a source to Appears on and removes it again (HSA-409)", async ({ page }) => {
    const seeded = await seedShowForReview();
    const [work] = await query<{ id: number }>(`SELECT id FROM works WHERE title = $1`, [seeded.workTitle]);
    const title = `Appears Album ${Date.now()}`;
    const [entity] = await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ('SOURCE') RETURNING id`);
    await query(`INSERT INTO sources (id, key, title, "updatedAt") VALUES ($1, $2, $3, now())`, [entity.id, `appears-${Date.now()}`, title]);
    await page.goto(`/admin/works/${work.id}`);
    await page.getByRole("button", { name: "Add a source" }).click();
    await page.getByRole("button", { name: "Find source of appearance 1" }).click();
    await page.getByRole("combobox", { name: "Search source of appearance 1 by name" }).fill(title);
    await page.getByRole("option", { name: new RegExp(`^${title}`) }).click();
    await page.getByRole("textbox", { name: "Where in the source, appearance 1" }).fill("Track 4");
    await saveFrameDraft(page);
    // The link is not a change of the work's own row, so the work's Changes list does not show it: read the table.
    await expect.poll(async () => (await query(`SELECT 1 FROM source_works WHERE "workId" = $1 AND "sourceId" = $2 AND place = 'Track 4'`, [work.id, entity.id])).length).toBe(1);
    await expect(page.getByRole("region", { name: "Unsaved changes" }).getByText("No unsaved changes")).toBeVisible();

    await page.getByRole("button", { name: "Remove appearance 1" }).click();
    await saveFrameDraft(page);
    await expect(page.getByText("Not on any source.")).toBeVisible();
    await expect.poll(async () => (await query(`SELECT 1 FROM source_works WHERE "workId" = $1`, [work.id])).length).toBe(0);
  });

  test("has nothing to save when nothing changed", async ({ page }) => {
    const seeded = await seedShowForReview();
    const [work] = await query<{ id: number }>(`SELECT id FROM works WHERE title = $1`, [seeded.workTitle]);
    await page.goto(`/admin/works/${work.id}`);
    // The save bar says so and offers nothing to save: its button waits for a change.
    const bar = page.getByRole("region", { name: "Unsaved changes" });
    await expect(bar.getByText("No unsaved changes")).toBeVisible();
    await expect(bar.getByRole("button", { name: "Review and save" })).toBeDisabled();
  });
});
