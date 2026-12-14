import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { entity, seedBookText } from "../support/lyric-work-seed";
import { openGroups } from "../support/record-editor-e2e";

// HSA-376: promote variants into a new version on the lyric page. One smoke test (HSA-471); the
// plan is in src/lib/lyrics/promote.test.ts, the flow's choices in promote-flow.test.ts, the two
// steps in promote-version.test.tsx and promote-review.test.tsx, the save and its Undo in
// tests/db/promote-variants.test.ts. Invented data only.

test.describe("a version made from variants on the lyric page", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("tick a variant, make the version, save; the version exists and the row moves to it", async ({ page }) => {
    const work = await seedBookText();
    const variantId = await entity("VARIANT");
    await query(`INSERT INTO variants (id, "versionId", name, "updatedAt") VALUES ($1, $2, 'Test change one', now())`, [variantId, work.book]);
    await query(`INSERT INTO variant_passages (id, "variantId", "passageId", change, wording, "updatedAt") VALUES ($1, $2, $3, 'CHANGED', 'line one of verse 1, changed', now())`, [
      await entity("VARIANT_PASSAGE"),
      variantId,
      work.passages[0],
    ]);
    await query(`UPDATE segments SET "workId" = $1, "wordsVersionId" = $2 WHERE id = $3`, [work.workId, work.book, work.segmentId]);
    await query(`INSERT INTO segment_variants (id, "segmentId", "variantId") VALUES ($1, $2, $3)`, [await entity("SEGMENT_VARIANT"), work.segmentId, variantId]);
    await page.goto(`/admin/works/${work.workId}/lyrics`);
    // The versions are groups that start as summaries (HSA-517); open, they stay open after the save.
    await openGroups(page);

    await page.getByRole("checkbox", { name: "Tick Test change one" }).check();
    await page.getByRole("toolbar", { name: "Ticked variants" }).getByRole("button", { name: "Make a version from these…" }).click();
    const version = page.getByRole("region", { name: /^New version of the words, from 1 variant/ });
    await version.getByRole("textbox", { name: "Name (needed)" }).fill("Later words");
    await version.getByRole("button", { name: "Next: review the rows" }).click();
    const review = page.getByRole("dialog", { name: "Review and save the new version" });
    await expect(review.getByRole("heading", { name: "1 row will move to it" })).toBeVisible();
    await review.getByRole("button", { name: "Save", exact: true }).click();

    await expect(review).toBeHidden();
    await expect(page.getByRole("button", { name: "Later words", exact: true })).toBeVisible();
    const [row] = await query<{ name: string }>(`SELECT v.name FROM segments s JOIN versions v ON v.id = s."wordsVersionId" WHERE s.id = $1`, [work.segmentId]);
    expect(row.name).toBe("Later words");
  });
});
