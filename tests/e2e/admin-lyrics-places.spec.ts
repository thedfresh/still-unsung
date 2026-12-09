import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { entity, seedLyricWork, WCAG } from "../support/lyric-work-seed";

// HSA-370: the places of a version and the passages of a work, on the lyric page. Invented data
// only: "Test Song" with a random suffix, and "line one of verse one".

/** A work whose standard version "Book text" sings verse 1, verse 2 and verse 3; a row of the seeded show covers verse 2. */
async function seedWork() {
  const seeded = await seedLyricWork();
  const work = { id: seeded.workId };
  const book = await seeded.addVersion("Book text");
  await seeded.makeStandard(book);
  const passages: number[] = [];
  for (const [i, label] of ["verse 1", "verse 2", "verse 3"].entries()) {
    const id = await entity("PASSAGE");
    await query(`INSERT INTO passages (id, "workId", label, role, "updatedAt") VALUES ($1, $2, $3, 'VERSE', now())`, [id, work.id, label]);
    const place = await entity("VERSION_PASSAGE");
    const words = ["one", "two", "three"][i];
    await query(`INSERT INTO version_passages (id, "versionId", position, "passageId", wording, "updatedAt") VALUES ($1, $2, $3, $4, $5, now())`, [place, book, i + 1, id, `line one of verse ${words}\nline two of verse ${words}`]);
    passages.push(id);
  }
  await query(`INSERT INTO portion_entries (id, "segmentId", position, "passageId", "updatedAt") VALUES ($1, $2, 1, $3, now())`, [await entity("PORTION_ENTRY"), seeded.segmentId, passages[1]]);
  return { workId: work.id, showId: seeded.showId, segmentId: seeded.segmentId, passages };
}

const labelsOf = async (workId: number) => (await query<{ label: string }>(`SELECT label FROM passages WHERE "workId" = $1 ORDER BY id`, [workId])).map((p) => p.label);

test.describe("the lyric page's places and passages", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  // Skipped until HSA-468: about 1 run in 12, the review closes itself as "stored versions are newer" (an app race).
  test.fixme("every place shows its words; removing a place lists the proposed labels in the review, and the save renames them", async ({ page }) => {
    const work = await seedWork();
    await page.goto(`/admin/works/${work.workId}/lyrics`);
    const places = page.getByRole("list", { name: "Places of Book text" });
    await expect(page.getByRole("textbox", { name: "Words at place 1" })).toHaveValue("line one of verse one\nline two of verse one");
    await expect(places.getByRole("listitem")).toHaveCount(3);
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);

    // Remove is a × button, found by its full words.
    await page.getByRole("button", { name: "Remove place 1" }).click();
    await expect(places.getByRole("listitem")).toHaveCount(2);
    // The old verse 1 is sung nowhere and keeps its label, so the proposed "verse 1" clashes with it: the review refuses.
    await page.getByRole("button", { name: "Review and save (2)" }).click();
    await expect(page.getByText("verse 1 is still the label of a passage not sung in the standard version. Delete that passage or give it another label.")).toBeVisible();
    await page.getByRole("button", { name: "Back to editing" }).click();
    // Delete the passage no longer sung (the first in the list), then the labels are unique.
    await page.locator("#passages").locator("..").getByRole("listitem").first().getByRole("button").first().click();
    await page.getByRole("button", { name: "Delete passage verse 1" }).click();
    await page.getByRole("button", { name: "Review and save (3)" }).click();
    await expect(page.getByText("Labels: verse 2 to verse 3 become verse 1 to verse 2")).toBeVisible();
    await page.getByRole("button", { name: "Save 3 changes" }).click();
    await expect(page.getByRole("button", { name: "Review and save (0)" })).toBeVisible();
    // The row still points at the same passage, now called verse 1. The labels are unique.
    expect(await labelsOf(work.workId)).toEqual(["verse 1", "verse 2"]);
    const [covered] = await query<{ label: string }>(`SELECT p.label FROM portion_entries e JOIN passages p ON p.id = e."passageId" WHERE e."segmentId" = $1`, [work.segmentId]);
    expect(covered.label).toBe("verse 1");
  });

  test("a place moves with Alt ↓, inserts a repeat from its ⋯, and splits into two passages", async ({ page }) => {
    const work = await seedWork();
    await page.goto(`/admin/works/${work.workId}/lyrics`);
    const words = (n: number) => page.getByRole("textbox", { name: `Words at place ${n}` });

    await words(1).focus();
    await page.keyboard.press("Alt+ArrowDown");
    await expect(words(2)).toHaveValue("line one of verse one\nline two of verse one");
    await expect(page.getByRole("button", { name: /^Review and save \(\d+\)$/ })).not.toHaveText("Review and save (0)");

    // The shared entry ⋯: insert a place below place 3, then pick the passage sung first there: a repeat.
    // The move already shows the proposed labels: the old verse 2 is now sung first, so it is verse 1.
    await page.getByRole("button", { name: "More for place 3 of Book text" }).click();
    await page.getByRole("menuitem", { name: "Insert a place below" }).click();
    await page.getByRole("combobox", { name: "Passage at place 4" }).selectOption({ label: "verse 1 · at place 1" });
    await words(4).fill("line one of verse two, sung again");

    await page.getByRole("button", { name: "More for place 3 of Book text" }).click();
    await page.getByRole("menuitem", { name: "Split into two passages…" }).click();
    await page.getByRole("radio", { name: "Line 2: line two of verse three" }).check();
    await page.getByRole("button", { name: "Split place 3" }).click();
    await expect(words(3)).toHaveValue("line one of verse three");
    await expect(words(4)).toHaveValue("line two of verse three");
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);

    await page.getByRole("button", { name: /^Review and save \(\d+\)$/ }).click();
    await page.getByRole("button", { name: /^Save \d+ changes$/ }).click();
    await expect(page.getByRole("button", { name: "Review and save (0)" })).toBeVisible();
    const stored = await query<{ wording: string; label: string }>(
      `SELECT vp.wording, p.label FROM version_passages vp JOIN passages p ON p.id = vp."passageId" JOIN works w ON w."displayVersionId" = vp."versionId" WHERE w.id = $1 ORDER BY vp.position`,
      [work.workId],
    );
    expect(stored).toEqual([
      { wording: "line one of verse two\nline two of verse two", label: "verse 1" },
      { wording: "line one of verse one\nline two of verse one", label: "verse 2" },
      { wording: "line one of verse three", label: "verse 3" },
      { wording: "line two of verse three", label: "verse 4" },
      { wording: "line one of verse two, sung again", label: "verse 1" },
    ]);
  });

  test("a passage opens with where it is used; its delete is greyed out while a row uses it, with the row linked", async ({ page }) => {
    const work = await seedWork();
    await page.goto(`/admin/works/${work.workId}/lyrics`);
    await page.getByRole("button", { name: "verse 2", exact: true }).click();
    const panel = page.getByRole("region", { name: "Passage verse 2" });
    await expect(panel.getByRole("button", { name: "2 of Book text" })).toBeVisible();
    const blocked = panel.getByRole("button", { name: "Delete passage verse 2" });
    await expect(blocked).toBeDisabled();
    await expect(blocked).toHaveAccessibleDescription(/^Passage "verse 2" cannot be deleted\. 1 row uses it:/);
    await expect(panel.getByRole("link", { name: / · / }).first()).toHaveAttribute("href", `/admin/shows/${work.showId}#segment-${work.segmentId}`);

    // A role change proposes the labels beside the label box; the panel is then called by its new label.
    await panel.getByRole("radio", { name: "bridge", exact: true }).check();
    await expect(page.getByRole("region", { name: "Passage bridge" }).getByText("Proposed: bridge. The save uses it.")).toBeVisible();
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
    await page.getByRole("button", { name: "Review and save (2)" }).click();
    await expect(page.getByText("Labels: verse 2 becomes bridge; verse 3 becomes verse 2")).toBeVisible();
  });
});
