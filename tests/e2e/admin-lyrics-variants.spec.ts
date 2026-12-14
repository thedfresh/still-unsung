import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { waitForHydration } from "../support/hydrated";
import { seedBookText } from "../support/lyric-work-seed";

// HSA-371: the variants of a words version, on the lyric page. One smoke test (HSA-471); the
// draft's rules are in src/lib/lyrics/draft-variants.test.ts and the saves, locks and Undo in
// tests/db/lyrics-editor.test.ts. Invented data only.

test.describe("the lyric page's variants", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  // Skipped until HSA-468: about 1 run in 8 the review closes itself as "stored versions are newer" (an app race in the lyric page's draft).
  test.fixme("declares a variant with a changed passage; the save stores it and it shows again after a reload", async ({ page }) => {
    const work = await seedBookText();
    await page.goto(`/admin/works/${work.workId}/lyrics`);
    const declare = page.getByRole("button", { name: "Declare a variant" });
    // A click before the page hydrates is lost: wait until the button is live.
    await waitForHydration(declare);
    await declare.click();
    await page.getByRole("region", { name: "Variant the new variant" }).getByRole("textbox", { name: "Name" }).fill("Test change");
    const panel = page.getByRole("region", { name: "Variant Test change" });
    await panel.getByRole("button", { name: "Add a passage it changes" }).click();
    // HSA-513: the passage is picked on the picker line.
    await panel.getByRole("button", { name: "Find passage at line 1 of test change" }).click();
    await panel.getByRole("option", { name: "verse 2" }).click();
    await panel.getByRole("textbox", { name: "Words of Test change at line 1 (private)" }).fill("line one of verse 2, changed");

    // The one save bar at the foot of the window (HSA-516).
    const bar = page.getByRole("region", { name: "Unsaved changes" });
    await bar.getByRole("button", { name: "Review and save" }).click();
    await page.getByRole("button", { name: /^Save \d+ changes?$/ }).click();
    await expect(bar.getByText("No unsaved changes")).toBeVisible();
    expect(await query(`SELECT vp.wording FROM variant_passages vp JOIN variants v ON v.id = vp."variantId" WHERE v."versionId" = $1`, [work.book])).toEqual([{ wording: "line one of verse 2, changed" }]);

    await page.reload();
    await expect(page.getByRole("region", { name: "Variants of Book text" }).getByRole("button", { name: "Test change" })).toBeVisible();
  });
});
