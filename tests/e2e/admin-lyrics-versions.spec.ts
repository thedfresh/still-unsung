import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { seedShowForReview } from "../support/show-review-seed";

// HSA-369: a work's lyric page. Invented data only: "Test Song" with a random suffix.

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function entity(kind: string): Promise<number> {
  return (await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ($1::"EntityKind") RETURNING id`, [kind]))[0].id;
}

/** A work with two words versions: "Book text", the standard, and "Used text", which a row takes its words from. */
async function seedWork() {
  const seeded = await seedShowForReview();
  const [work] = await query<{ id: number }>(`SELECT id FROM works WHERE title = $1`, [seeded.workTitle]);
  const version = async (name: string) => {
    const id = await entity("VERSION");
    await query(`INSERT INTO versions (id, "workId", name, "updatedAt") VALUES ($1, $2, $3, now())`, [id, work.id, name]);
    return id;
  };
  const book = await version("Book text");
  const used = await version("Used text");
  await query(`UPDATE works SET "displayVersionId" = $1 WHERE id = $2`, [book, work.id]);
  const [row] = await query<{ id: number }>(`SELECT s.id FROM segments s JOIN sets t ON t.id = s."setId" WHERE t."showId" = $1 ORDER BY s."sortKey" LIMIT 1`, [seeded.showId]);
  await query(`UPDATE segments SET "wordsVersionId" = $1 WHERE id = $2`, [used, row.id]);
  return { workId: work.id, title: seeded.workTitle, book, used };
}

test.describe("the lyric page", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("the work editor links it; it loads without violations; a new version based on another, made the standard, saves and can be undone", async ({ page }) => {
    const work = await seedWork();
    await page.goto(`/admin/works/${work.workId}`);
    await page.getByRole("link", { name: "Lyrics ↗" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Lyrics of ${work.title}`);
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);

    await page.getByRole("button", { name: "+ Add a version of the words" }).click();
    await page.getByRole("textbox", { name: "Name", exact: true }).fill("Sung text");
    await page.getByRole("combobox", { name: "Based on" }).selectOption({ label: "Book text" });
    // A remove is a × button, found by its full words.
    await expect(page.getByRole("button", { name: "Remove based on Book text" })).toBeVisible();
    await page.getByRole("radio", { name: "Show Sung text by default" }).check();
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);

    await page.getByRole("button", { name: "Review and save (3)" }).click();
    await expect(page.getByText("Rows keep their words version.")).toBeVisible();
    await page.getByRole("button", { name: "Save 3 changes" }).click();
    await expect(page.getByRole("button", { name: "Review and save (0)" })).toBeVisible();

    const [stored] = await query<{ name: string }>(`SELECT v.name FROM works w JOIN versions v ON v.id = w."displayVersionId" WHERE w.id = $1`, [work.workId]);
    expect(stored.name).toBe("Sung text");
    await page.reload();
    await expect(page.getByRole("radio", { name: "Show Sung text by default" })).toBeChecked();

    // History lists the save with Undo; the undo page undoes it.
    await page.getByRole("tab", { name: "History" }).click();
    await page.getByRole("button", { name: /^Undo change \d+$/ }).first().click();
    await expect(page).toHaveURL(/\/admin\/changes\/\d+\/undo$/);
    await page.getByRole("button", { name: "Confirm undo" }).click();

    // The undo took the new version away and gave the standard back to "Book text".
    await expect.poll(async () => (await query<{ name: string }>(`SELECT name FROM versions WHERE "workId" = $1 AND name = $2`, [work.workId, "Sung text"])).length).toBe(0);
    const [shown] = await query<{ name: string }>(`SELECT v.name FROM works w JOIN versions v ON v.id = w."displayVersionId" WHERE w.id = $1`, [work.workId]);
    expect(shown.name).toBe("Book text");
    await page.goto(`/admin/works/${work.workId}/lyrics`);
    await expect(page.getByRole("radio", { name: "Show Book text by default" })).toBeChecked();
    await expect(page.getByRole("button", { name: "Sung text", exact: true })).toHaveCount(0);
  });

  test("a version a row uses cannot be deleted, with the reason; another is deleted in the draft and brought back", async ({ page }) => {
    const work = await seedWork();
    await page.goto(`/admin/works/${work.workId}/lyrics`);

    await page.getByRole("button", { name: "Used text", exact: true }).click();
    await page.getByRole("button", { name: "More for version Used text" }).click();
    const blocked = page.getByRole("button", { name: "Delete version Used text" });
    await expect(blocked).toBeDisabled();
    await expect(blocked).toHaveAccessibleDescription("It cannot be deleted while it is used by 1 row.");

    await page.getByRole("button", { name: "Book text", exact: true }).click();
    await page.getByRole("button", { name: "More for version Book text" }).click();
    await page.getByRole("button", { name: "Delete version Book text" }).click();
    await expect(page.getByRole("heading", { name: "Deleted: Book text" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Review and save (2)" })).toBeVisible();
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
    await page.getByRole("button", { name: "Undo the delete of Book text" }).click();
    await expect(page.getByRole("button", { name: "Review and save (0)" })).toBeVisible();
    await expect(page.getByRole("radio", { name: "Show Book text by default" })).toBeChecked();
  });
});
