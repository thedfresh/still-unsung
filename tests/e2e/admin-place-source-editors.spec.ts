import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { expectCleanPage } from "../support/clean-page";
import { expectUndoInHistory, openGroups, saveFrameDraft, seedPlace, seedSource } from "../support/record-editor-e2e";
import { entity, row, songWorkKind } from "../support/show-builder";

// One smoke test for each editor (HSA-472): it opens, saves one change and shows the result. Each
// waits for what the page shows, never for a fixed time. What the editors save, refuse and switch
// is in `tests/db/place-source-editors.test.ts`. The place's names (order, the main name, a name in use) are
// in `place-editor.test.tsx`; the source's Zotero read-only fields and contents are in
// `source-editor.test.tsx`. Invented data only.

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
    await openGroups(page);
    await expectCleanPage(page);

    await page.getByRole("button", { name: "Add a name" }).click();
    // A name is called by its saved spelling, a new one "the new name" (HSA-538).
    await page.getByRole("textbox", { name: /^Spelling of the new name\b/ }).fill(`${name} Annex`);
    await saveFrameDraft(page);
    await expect(page.getByRole("region", { name: "Unsaved changes" }).getByText("No unsaved changes")).toBeVisible();
    // Once saved, the new name can be the main name (item 194).
    await expect(page.getByRole("textbox", { name: `Spelling of the name "${name} Annex"` })).toHaveValue(`${name} Annex`);
    await expect(page.getByRole("radio", { name: `Main name: the name "${name} Annex"` })).toBeEnabled();
    await expectUndoInHistory(page, "place");
  });

  test("a source with a creator and a content row has no accessibility violation", async ({ page }) => {
    const id = await seedSource(`Test Source ${randomBytes(4).toString("hex")}`);
    await query(`INSERT INTO source_creators ("sourceId", position, name, "creatorType") VALUES ($1, 1, 'Invented Creator', 'author')`, [id]);
    await page.goto(`/admin/sources/${id}`);
    await openGroups(page);
    await page.getByRole("button", { name: "Add a content" }).click();
    // A creator is named by its name, a new content "the new work" (HSA-538).
    await expect(page.getByRole("textbox", { name: "Name of Invented Creator" })).toHaveValue("Invented Creator");
    await expect(page.getByRole("button", { name: "More for the new work" })).toBeVisible();
    await expect(page.getByRole("textbox", { name: /^Order of / })).toHaveCount(0);
    await expectCleanPage(page);
  });

  test("Alt+↓ on a content's drag handle moves it down, and the save keeps the new order", async ({ page }) => {
    const tag = randomBytes(4).toString("hex");
    const id = await seedSource(`Test Source ${tag}`);
    const kind = await songWorkKind();
    const titles = [`Test Song A ${tag}`, `Test Song B ${tag}`];
    for (const [i, title] of titles.entries()) {
      const work = await row("works", ["id", "title", "workKindId"], [await entity("WORK"), title, kind]);
      await row("source_works", ["id", "sourceId", "workId", "position"], [await entity("SOURCE_WORK"), id, work, i + 1]);
    }
    await page.goto(`/admin/sources/${id}`);
    await openGroups(page);
    const contents = page.getByRole("list", { name: "Contents" });
    await expect(contents.getByRole("listitem").first()).toContainText(titles[0]);

    // A content is named by its work (HSA-538).
    await page.getByRole("img", { name: `Drag ${titles[0]}` }).focus();
    await page.keyboard.press("Alt+ArrowDown");
    await expect(contents.getByRole("listitem").first()).toContainText(titles[1]);
    // One move is one change in the bar (HSA-528). It gives two rows new positions, so the server's
    // review lists both, and one save writes them.
    const bar = page.getByRole("region", { name: "Unsaved changes" });
    await expect(bar).toContainText("1 unsaved change");
    await saveFrameDraft(page);
    const review = page.getByRole("dialog", { name: "Review the changes" });
    await expect(review.getByText("Changed 2 source works.")).toBeVisible();
    await review.getByRole("button", { name: "Save 2 changes" }).click();
    await expect(bar.getByText("No unsaved changes")).toBeVisible();

    await page.reload();
    await openGroups(page);
    await expect(page.getByRole("list", { name: "Contents" }).getByRole("listitem").first()).toContainText(titles[1]);
    const stored = await query<{ title: string }>(`SELECT w.title FROM source_works s JOIN works w ON w.id = s."workId" WHERE s."sourceId" = $1 ORDER BY s.position`, [id]);
    expect(stored.map((r) => r.title)).toEqual([titles[1], titles[0]]);
  });

  test("the source editor saves a credit line, and lists the change with an Undo link", async ({ page }) => {
    const id = await seedSource(`Test Source ${randomBytes(4).toString("hex")}`);
    await page.goto(`/admin/sources/${id}`);
    await openGroups(page);
    await expectCleanPage(page);

    await page.getByRole("textbox", { name: /^Credit line/ }).fill("Courtesy of the test estate");
    await saveFrameDraft(page);
    await expect(page.getByRole("region", { name: "Unsaved changes" }).getByText("No unsaved changes")).toBeVisible();
    await expect(page.getByRole("textbox", { name: /^Credit line/ })).toHaveValue("Courtesy of the test estate");
    await expectUndoInHistory(page, "source");
  });
});
