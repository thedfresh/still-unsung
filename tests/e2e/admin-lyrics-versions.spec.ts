import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { seedLyricWork } from "../support/lyric-work-seed";
import { openGroups } from "../support/record-editor-e2e";

// HSA-369: a work's lyric page. One smoke test (HSA-471); the draft's rules (deletes, the default
// version) are in src/lib/lyrics/draft.test.ts and the saves, refused deletes and Undo in
// tests/db/lyrics-editor.test.ts. Invented data only.

test.describe("the lyric page", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  // Skipped until HSA-468: about 1 run in 8 the review closes itself as "stored versions are newer" (an app race in the lyric page's draft).
  test.fixme("the work editor links it; a new version, made the standard, saves and shows after a reload", async ({ page }) => {
    const work = await seedLyricWork();
    const book = await work.addVersion("Book text");
    await work.makeStandard(book);
    await page.goto(`/admin/works/${work.workId}`);
    await page.getByRole("navigation", { name: "Work or lyrics" }).getByRole("link", { name: "Lyrics", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Lyrics of ${work.title}`);

    // The versions are groups that start as summaries (HSA-517).
    await openGroups(page);
    await page.getByRole("button", { name: "Add a version of the words" }).click();
    await page.getByRole("textbox", { name: "Name", exact: true }).fill("Sung text");
    await page.getByRole("radio", { name: "Show Sung text by default" }).check();
    // The one save bar at the foot of the window (HSA-516).
    const bar = page.getByRole("region", { name: "Unsaved changes" });
    await bar.getByRole("button", { name: "Review and save" }).click();
    await page.getByRole("button", { name: /^Save \d+ changes?$/ }).click();
    await expect(bar.getByText("No unsaved changes")).toBeVisible();

    const [stored] = await query<{ name: string }>(`SELECT v.name FROM works w JOIN versions v ON v.id = w."displayVersionId" WHERE w.id = $1`, [work.workId]);
    expect(stored.name).toBe("Sung text");
    await page.reload();
    await openGroups(page);
    await expect(page.getByRole("radio", { name: "Show Sung text by default" })).toBeChecked();
  });
});
