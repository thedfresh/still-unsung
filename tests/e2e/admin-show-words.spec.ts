import { randomBytes } from "node:crypto";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { expectCleanPage } from "../support/clean-page";
import { expect, test } from "../support/e2e";
import { addSetlist, addShow, entity, listValue, songWorkKind } from "../support/show-builder";

// HSA-372: the opened row's Words & notes band: the variants used of the row's words version,
// the passages covered in order, and the renditions. Invented data only: "Test Song" with a
// random suffix, "Test change", and "line one of verse one". The tests run at desktop width.

/** A song whose words version "Book text" sings verse 1, chorus, verse 2, chorus; a row of a show takes its words from it. */
async function seedSong() {
  const tag = randomBytes(4).toString("hex");
  const [work, kind] = [await entity("WORK"), await songWorkKind()];
  await query(`INSERT INTO works (id, title, "workKindId", "updatedAt") VALUES ($1, $2, $3, now())`, [work, `Test Song ${tag}`, kind]);
  const passage = async (label: string, role: string) => {
    const id = await entity("PASSAGE");
    await query(`INSERT INTO passages (id, "workId", label, role, "updatedAt") VALUES ($1, $2, $3, $4::"PassageRole", now())`, [id, work, label, role]);
    return id;
  };
  const [v1, chorus, v2] = [await passage("verse 1", "VERSE"), await passage("chorus", "CHORUS"), await passage("verse 2", "VERSE")];
  const book = await entity("VERSION");
  await query(`INSERT INTO versions (id, "workId", name, "updatedAt") VALUES ($1, $2, 'Book text', now())`, [book, work]);
  for (const [i, id] of [v1, chorus, v2, chorus].entries()) {
    await query(`INSERT INTO version_passages (id, "versionId", position, "passageId", wording, "updatedAt") VALUES ($1, $2, $3, $4, $5, now())`, [await entity("VERSION_PASSAGE"), book, i + 1, id, "line one of verse one"]);
  }
  const variant = await entity("VARIANT");
  await query(`INSERT INTO variants (id, "versionId", name, "updatedAt") VALUES ($1, $2, 'Test change', now())`, [variant, book]);
  const showId = await addShow({ slug: `words-${tag}`, year: 1981, month: 3, day: 14 });
  const setType = await listValue("set_types", "name", `Set ${tag}`, { displayName: "First set" });
  const { segmentIds } = await addSetlist(showId, setType, [{ workId: work }, { workId: work }]);
  await query(`UPDATE segments SET "wordsVersionId" = $1 WHERE id = $2`, [book, segmentIds[0]]);
  return { showId, work, segmentId: segmentIds[0], chorus, variant, row: `segment 1 Test Song ${tag}`, other: `segment 2 Test Song ${tag}` };
}

const portionOf = (segmentId: number) =>
  query<{ label: string; position: number }>(`SELECT p.label, e.position FROM portion_entries e JOIN passages p ON p.id = e."passageId" WHERE e."segmentId" = $1 ORDER BY e.position`, [segmentId]);
const renditionsOf = (segmentId: number) =>
  query<{ description: string; passageId: number | null; portionEntryId: number | null }>(`SELECT description, "passageId", "portionEntryId" FROM renditions WHERE "segmentId" = $1 ORDER BY id`, [segmentId]);
const ticksOf = (segmentId: number) => query<{ variantId: number }>(`SELECT "variantId" FROM segment_variants WHERE "segmentId" = $1`, [segmentId]);

test.describe("the Words & notes band of a row in the show editor (HSA-372)", () => {
  test.beforeEach(async ({ context, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "These tests run at desktop width; the tablet layout has its own tests.");
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("ticks a variant, fills and edits the passages covered, adds a rendition; saves, reloads, and leaves out a passage a rendition names", async ({ page }) => {
    const seeded = await seedSong();
    await page.goto(`/admin/shows/${seeded.showId}`);

    // A row with no words version can pick no variant.
    await page.getByRole("button", { name: `Details of ${seeded.other}` }).click();
    await expect(page.getByRole("region", { name: `Variants used on ${seeded.other}` }).getByText("None can be picked: the row names no words version.")).toBeVisible();

    await page.getByRole("button", { name: `Details of ${seeded.row}` }).click();
    const variants = page.getByRole("region", { name: `Variants used on ${seeded.row}` });
    await expect(variants.getByText("Variants used, of Book text")).toBeVisible();
    await variants.getByRole("checkbox", { name: "Test change" }).check();
    await expect(variants.getByRole("button", { name: "Untick the variant Test change" })).toBeVisible();
    // HSA-373: declaring a variant opens the work's lyric page in this show's draft.
    await expect(variants.getByRole("link", { name: "+ Declare a variant" })).toHaveAttribute("href", new RegExp(`\\?show=${seeded.showId}&row=seg-${seeded.segmentId}&declare=1&version=\\d+$`));

    // Empty means not listed; fill in from the words version, then leave out verse 2 and add a new passage.
    const covered = page.getByRole("region", { name: `Passages covered on ${seeded.row}` });
    await expect(covered.getByText("Leave it empty until someone checks the tape.")).toBeVisible();
    await covered.getByRole("button", { name: "+ Fill in from the words version (4 places)" }).click();
    const list = covered.getByRole("list", { name: `Passages covered, in order, on ${seeded.row}` });
    await expect(list.getByRole("listitem")).toHaveCount(4);
    await list.getByRole("button", { name: "Remove verse 2 from the passages covered" }).click();
    await covered.getByRole("combobox", { name: "+ Add a passage" }).selectOption({ label: "+ New passage: verse 3" });
    await expect(list.getByRole("listitem")).toHaveCount(4);
    await expect(list.getByText("new passage, made in this save")).toBeVisible();
    // Alt ↑ moves verse 3 above the second chorus.
    await list.getByRole("listitem").nth(3).getByRole("button", { name: "Remove verse 3 from the passages covered" }).press("Alt+ArrowUp");
    await expect(list.getByRole("listitem").nth(2)).toContainText("verse 3");

    // A rendition: the description is enough; it names the second chorus.
    const renditions = page.getByRole("region", { name: `Renditions on ${seeded.row}` });
    await renditions.getByRole("button", { name: "+ Add a rendition" }).click();
    await expect(renditions.getByText("A rendition needs a description.")).toBeVisible();
    await renditions.getByRole("textbox", { name: "Description of rendition 1 (needed)" }).fill("sings the chorus twice");
    await renditions.getByRole("button", { name: "+ Passage and words as sung" }).click();
    await renditions.getByRole("combobox", { name: "Passage", exact: true }).selectOption({ label: "chorus" });
    await renditions.getByRole("combobox", { name: "Which time" }).selectOption({ label: "2nd time" });
    await expect(page.getByText("1 rendition").first()).toBeVisible();
    await expectCleanPage(page);

    const bar = page.getByRole("region", { name: "Unsaved changes" });
    await bar.getByRole("button", { name: "Review and save" }).click();
    await expect(page.getByText("Rendition on segment 1: sings the chorus twice").first()).toBeVisible();
    await expect(page.getByText("“sings the chorus twice”").first()).toBeVisible();
    await page.getByRole("button", { name: /^Save \d+ changes?$/ }).click();
    await expect.poll(async () => (await renditionsOf(seeded.segmentId)).length).toBe(1);
    expect(await portionOf(seeded.segmentId)).toEqual([
      { label: "verse 1", position: 1 },
      { label: "chorus", position: 2 },
      { label: "verse 3", position: 3 },
      { label: "chorus", position: 4 },
    ]);
    expect(await ticksOf(seeded.segmentId)).toEqual([{ variantId: seeded.variant }]);
    const [stored] = await renditionsOf(seeded.segmentId);
    expect(stored.passageId).toBe(seeded.chorus);
    expect(stored.portionEntryId).not.toBeNull();

    // On reload, the band shows what saved. The words version is locked while a variant is ticked.
    await page.reload();
    await page.getByRole("button", { name: `Details of ${seeded.row}` }).click();
    await expect(variants.getByRole("checkbox", { name: "Test change" })).toBeChecked();
    await expect(page.getByText("To change the words version, untick its variants used first.")).toBeVisible();
    await expect(list.getByRole("listitem")).toHaveCount(4);
    await expect(renditions.getByRole("textbox", { name: "Description of rendition 1 (needed)" })).toHaveValue("sings the chorus twice");
    await expect(renditions.getByRole("combobox", { name: "Which time" })).toHaveValue(/.+/);

    // Leave out the chorus the rendition names: the review lists it before the save. Untick the variant.
    await list.getByRole("button", { name: "Remove chorus (no. 4) from the passages covered" }).click();
    await variants.getByRole("button", { name: "Untick the variant Test change" }).click();
    await bar.getByRole("button", { name: "Review and save" }).click();
    await expect(page.getByRole("checkbox", { name: "Passage covered of segment 1: chorus Removed" })).toBeChecked();
    await expect(page.getByRole("checkbox", { name: "Rendition on segment 1: sings the chorus twice Changed" })).toBeChecked();
    await expect(page.getByText(/: removed \(was #\d+\)/).first()).toBeVisible();
    await page.getByRole("button", { name: /^Save \d+ changes?$/ }).click();
    await expect.poll(async () => (await portionOf(seeded.segmentId)).length).toBe(3);
    expect(await ticksOf(seeded.segmentId)).toEqual([]);
    expect(await renditionsOf(seeded.segmentId)).toEqual([{ description: "sings the chorus twice", passageId: seeded.chorus, portionEntryId: null }]);
  });
});
