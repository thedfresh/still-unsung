import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { entity, seedBookText } from "../support/lyric-work-seed";
import { openGroups } from "../support/record-editor-e2e";

// HSA-374: a rendition becomes a variant from its ⋯ on the lyric page. One smoke test
// (HSA-471); the form's states are in rendition-variant-form.test.tsx, the save and its Undo in
// tests/db/rendition-to-variant.test.ts. Invented data only.

test.describe("a rendition made a variant on the lyric page", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("the form opens filled in; the save makes the variant and removes the rendition", async ({ page }) => {
    const work = await seedBookText();
    await query(`UPDATE segments SET "workId" = $1, "wordsVersionId" = $2 WHERE id = $3`, [work.workId, work.book, work.segmentId]);
    const rendition = await entity("RENDITION");
    await query(`INSERT INTO renditions (id, "segmentId", "passageId", change, description, wording, "updatedAt") VALUES ($1, $2, $3, 'CHANGED', 'sings verse 2 another way', 'line one of verse 2, changed', now())`, [
      rendition,
      work.segmentId,
      work.passages[1],
    ]);
    await page.goto(`/admin/works/${work.workId}/lyrics`);
    // The renditions are in the group "Where it varied", which starts as a summary (HSA-517).
    await openGroups(page);

    const renditions = page.getByRole("region", { name: "Renditions, by show date" });
    await renditions.getByRole("button", { name: /^More for the rendition / }).click();
    await page.getByRole("menuitem", { name: "Make a variant…" }).click();
    const form = page.getByRole("region", { name: "Make a variant from this rendition" });
    await expect(form.getByRole("textbox", { name: "Description" })).toHaveValue("sings verse 2 another way");
    await form.getByRole("textbox", { name: "Name" }).fill("Test change");
    await form.getByRole("button", { name: "Make the variant" }).click();

    await expect(renditions.getByText("No rendition yet.")).toBeVisible();
    await expect(page.getByRole("region", { name: "Variants of Book text" }).getByRole("button", { name: "Test change" }).first()).toBeVisible();
  });
});
