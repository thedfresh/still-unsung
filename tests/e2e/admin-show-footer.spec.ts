import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { expectCleanPage } from "../support/clean-page";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { addSetlist, addShow, entity, listValue, row, songWorkKind, freeDate } from "../support/show-builder";

// HSA-351: the record footer of the show, a set and the opened row: the "Public" check box and
// "+ Page text", which opens the Markdown page text with a preview. Invented data only. The
// editor is for desktop and tablet landscape; these tests run at desktop width.

async function seedShow() {
  const tag = randomBytes(4).toString("hex");
  const workId = await entity("WORK");
  await row("works", ["id", "title", "workKindId"], [workId, `Lantern ${tag}`, await songWorkKind()]);
  const showId = await addShow({ slug: `footer-${tag}`, ...(await freeDate()) });
  const setType = await listValue("set_types", "name", `Set ${tag}`, { displayName: "First set" });
  const { setId, segmentIds } = await addSetlist(showId, setType, [{ workId }]);
  return { showId, setId, segmentId: segmentIds[0], row: `segment 1 Lantern ${tag}` };
}

/** The page text and public mark of the show, the set and the segment, in that order. */
async function stored(ids: number[]) {
  const rows = await query<{ id: number; pageText: string | null; isPublic: boolean }>(`SELECT id, "pageText", "isPublic" FROM entities WHERE id = ANY($1)`, [ids]);
  return ids.map((id) => {
    const found = rows.find((r) => r.id === id)!;
    return { pageText: found.pageText, isPublic: found.isPublic };
  });
}

test.describe("the record footer of the show, a set and a row (HSA-351)", () => {
  test.beforeEach(async ({ context, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "These tests run at desktop width; the tablet layout has its own tests.");
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("sets page text and the public mark on all three levels, previews the Markdown, saves, then clears them", async ({ page }) => {
    const seeded = await seedShow();
    const ids = [seeded.showId, seeded.setId, seeded.segmentId];
    await page.goto(`/admin/shows/${seeded.showId}`);
    const bar = page.getByRole("region", { name: "Unsaved changes" });

    // The show: in the left column, after the show's facts.
    const show = page.getByRole("region", { name: "The show", exact: true }).getByRole("group", { name: "Page text and visibility of the show" });
    await show.getByRole("button", { name: "Add page text to the show" }).click();
    const showText = show.getByRole("textbox", { name: /^Page text of the show/ });
    await expect(showText).toBeFocused();
    await showText.fill("A **bold** start.");
    await show.getByRole("button", { name: "Preview page text of the show" }).click();
    await expect(show.getByRole("region", { name: "Preview of page text of the show" }).locator("strong")).toHaveText("bold");
    await show.getByRole("button", { name: "Write page text of the show" }).click();
    await show.getByRole("checkbox", { name: "Public: readers can see the show" }).uncheck();

    // The set: at the foot of the set's details.
    await page.getByText("Band and why incomplete (set 1)").click();
    const set = page.getByRole("group", { name: "Page text and visibility of set 1" });
    await set.getByRole("button", { name: "Add page text to set 1" }).click();
    await set.getByRole("textbox", { name: /^Page text of set 1/ }).fill("Words for the set.");
    await set.getByRole("checkbox", { name: "Public: readers can see set 1" }).uncheck();

    // The row: at the foot of the opened row, with Close on the same line.
    const article = page.getByRole("article", { name: seeded.row });
    await expect(article.getByText("private", { exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: `Details of ${seeded.row}` }).click();
    const footer = page.getByRole("region", { name: `Details of ${seeded.row}` }).getByRole("group", { name: `Page text and visibility of ${seeded.row}` });
    await footer.getByRole("button", { name: `Add page text to ${seeded.row}` }).click();
    await footer.getByRole("textbox", { name: new RegExp(`^Page text of ${seeded.row}`) }).fill("Words for the row.");
    await footer.getByRole("checkbox", { name: `Public: readers can see ${seeded.row}` }).uncheck();
    await expectCleanPage(page);
    await footer.getByRole("button", { name: `Close the details of ${seeded.row}` }).click();
    // A closed row that readers cannot see says so.
    await expect(article.getByText("private", { exact: true })).toBeVisible();

    await expect(bar.getByText("3 unsaved changes")).toBeVisible();
    await bar.getByRole("button", { name: "Review and save" }).click();
    await page.getByRole("button", { name: "Save 3 changes" }).click();
    await expect.poll(async () => (await stored(ids))[2].pageText).toBe("Words for the row.");
    expect(await stored(ids)).toEqual([
      { pageText: "A **bold** start.", isPublic: false },
      { pageText: "Words for the set.", isPublic: false },
      { pageText: "Words for the row.", isPublic: false },
    ]);

    // After a reload each footer opens with its stored text; clear all three and make them public.
    await page.reload();
    await page.getByRole("textbox", { name: /^Page text of the show/ }).fill("");
    await page.getByRole("checkbox", { name: "Public: readers can see the show" }).check();
    await page.getByText("Band and why incomplete (set 1)").click();
    await page.getByRole("textbox", { name: /^Page text of set 1/ }).fill("");
    await page.getByRole("checkbox", { name: "Public: readers can see set 1" }).check();
    await page.getByRole("button", { name: `Details of ${seeded.row}` }).click();
    await page.getByRole("textbox", { name: new RegExp(`^Page text of ${seeded.row}`) }).fill("");
    await page.getByRole("checkbox", { name: `Public: readers can see ${seeded.row}` }).check();
    await bar.getByRole("button", { name: "Review and save" }).click();
    await page.getByRole("button", { name: "Save 3 changes" }).click();
    await expect.poll(async () => (await stored(ids))[2].isPublic).toBe(true);
    expect(await stored(ids)).toEqual([
      { pageText: null, isPublic: true },
      { pageText: null, isPublic: true },
      { pageText: null, isPublic: true },
    ]);
  });
});
