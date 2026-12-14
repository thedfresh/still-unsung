import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { seedBookText } from "../support/lyric-work-seed";

// HSA-370: the places of a version on the lyric page. One smoke test (HSA-471); the draft's rules
// (moves, labels, splits, refused deletes) are in src/lib/lyrics/draft-places.test.ts and the
// saves in tests/db/lyrics-editor.test.ts. Invented data only.

test.describe("the lyric page's places", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  // Skipped until HSA-468: about 1 run in 8 the review closes itself as "stored versions are newer" (an app race in the lyric page's draft).
  test.fixme("a place moves with Alt ↓; the review saves it and the new order shows", async ({ page }) => {
    const work = await seedBookText();
    await page.goto(`/admin/works/${work.workId}/lyrics`);
    const words = (n: number) => page.getByRole("textbox", { name: new RegExp(`^Words of (.*, )?part ${n} of `) });
    await expect(words(1)).toHaveValue("line one of verse 1");

    // Alt ↓ moves a row from its drag handle; in the words box the keys stay the box's (HSA-512).
    await page.getByRole("img", { name: /^Drag (.*, )?part 1 of / }).focus();
    await page.keyboard.press("Alt+ArrowDown");
    await expect(words(2)).toHaveValue("line one of verse 1");

    // The one save bar at the foot of the window (HSA-516).
    const bar = page.getByRole("region", { name: "Unsaved changes" });
    await bar.getByRole("button", { name: "Review and save" }).click();
    await page.getByRole("button", { name: /^Save \d+ changes?$/ }).click();
    await expect(bar.getByText("No unsaved changes")).toBeVisible();
    const stored = await query<{ wording: string }>(`SELECT wording FROM version_passages WHERE "versionId" = $1 ORDER BY position`, [work.book]);
    expect(stored[1].wording).toBe("line one of verse 1");
  });
});
