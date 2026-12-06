import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { entity, seedLyricWork, WCAG } from "../support/lyric-work-seed";

// HSA-371: the variants of a words version, on the lyric page. Invented data only: "Test Song"
// with a random suffix, "Test change", and "line one of verse two".

/** A work whose standard version "Book text" sings verse 1, verse 2 and verse 3. */
async function seedWork() {
  const seeded = await seedLyricWork();
  const book = await seeded.addVersion("Book text");
  await seeded.makeStandard(book);
  const passages: number[] = [];
  for (const [i, label] of ["verse 1", "verse 2", "verse 3"].entries()) {
    const id = await entity("PASSAGE");
    await query(`INSERT INTO passages (id, "workId", label, role, "updatedAt") VALUES ($1, $2, $3, 'VERSE', now())`, [id, seeded.workId, label]);
    await query(`INSERT INTO version_passages (id, "versionId", position, "passageId", wording, "updatedAt") VALUES ($1, $2, $3, $4, $5, now())`, [await entity("VERSION_PASSAGE"), book, i + 1, id, `line one of ${label}`]);
    passages.push(id);
  }
  return { ...seeded, book, passages };
}

/** A variant of `versionId` named `name`; with `segmentId`, that row takes its words from the version and ticks the variant. */
async function addVariant(versionId: number, name: string, segmentId?: number) {
  const id = await entity("VARIANT");
  await query(`INSERT INTO variants (id, "versionId", name, "updatedAt") VALUES ($1, $2, $3, now())`, [id, versionId, name]);
  if (segmentId !== undefined) {
    await query(`UPDATE segments SET "wordsVersionId" = $1 WHERE id = $2`, [versionId, segmentId]);
    await query(`INSERT INTO segment_variants (id, "segmentId", "variantId") VALUES ($1, $2, $3)`, [await entity("SEGMENT_VARIANT"), segmentId, id]);
  }
  return id;
}

test.describe("the lyric page's variants", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("declares a variant with a changed and a left-out passage; the review lists it, the save stores it, and it shows again after a reload", async ({ page }) => {
    const work = await seedWork();
    await page.goto(`/admin/works/${work.workId}/lyrics`);
    await page.getByRole("button", { name: "+ Declare a variant" }).click();
    await page.getByRole("region", { name: "Variant the new variant" }).getByRole("textbox", { name: "Name" }).fill("Test change");
    const panel = page.getByRole("region", { name: "Variant Test change" });
    await panel.getByRole("textbox", { name: "Description" }).fill("sings verse 2 another way");

    await panel.getByRole("button", { name: "+ Add a passage it changes" }).click();
    await panel.getByRole("combobox", { name: "Passage at line 1 of Test change" }).selectOption({ label: "verse 2" });
    await panel.getByRole("textbox", { name: "Words of Test change at line 1 (private)" }).fill("line one of verse 2, changed");
    await panel.getByRole("button", { name: "+ Add a passage it changes" }).click();
    await panel.getByRole("combobox", { name: "Passage at line 2 of Test change" }).selectOption({ label: "verse 3" });
    await panel.getByRole("listitem", { name: "Line 2: verse 3" }).getByRole("radio", { name: "Left out" }).check();
    await expect(panel.getByRole("listitem", { name: "Line 2: verse 3" }).getByText("none: left out")).toBeVisible();
    await expect(panel.getByText("used at no show")).toBeVisible();
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);

    await page.getByRole("button", { name: "Review and save (3)" }).click();
    await expect(page.getByText("Variant: Test change", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Save 3 changes" }).click();
    await expect(page.getByRole("button", { name: "Review and save (0)" })).toBeVisible();
    const stored = await query<{ label: string; change: string; wording: string | null }>(
      `SELECT p.label, vp.change::text AS change, vp.wording FROM variant_passages vp JOIN variants v ON v.id = vp."variantId" JOIN passages p ON p.id = vp."passageId" WHERE v."versionId" = $1 ORDER BY vp.id`,
      [work.book],
    );
    expect(stored).toEqual([
      { label: "verse 2", change: "CHANGED", wording: "line one of verse 2, changed" },
      { label: "verse 3", change: "LEFT_OUT", wording: null },
    ]);

    // After a reload it is listed under its version, used at no show, and in the rail.
    await page.reload();
    await expect(page.getByRole("region", { name: "Variants of Book text" }).getByRole("button", { name: "Test change" })).toBeVisible();
    await page.getByRole("list", { name: "Variants of Book text" }).getByRole("button", { name: "Test change" }).click();
    await expect(page.getByRole("region", { name: "Variant Test change" }).getByRole("textbox", { name: "Words of Test change at line 1 (private)" })).toHaveValue("line one of verse 2, changed");
  });

  test("a variant a row ticks: Used at links the row, its version is locked with the reason, and its delete is greyed out; a variant no row ticks is deleted", async ({ page }) => {
    const work = await seedWork();
    await addVariant(work.book, "Ticked change", work.segmentId);
    const unused = await addVariant(work.book, "Unused change");
    await page.goto(`/admin/works/${work.workId}/lyrics`);
    const list = page.getByRole("list", { name: "Variants of Book text" });
    await expect(list.getByText("· used at 1 show")).toBeVisible();

    await list.getByRole("button", { name: "Ticked change" }).click();
    const ticked = page.getByRole("region", { name: "Variant Ticked change" });
    await expect(ticked.getByRole("link", { name: / · / })).toHaveAttribute("href", `/admin/shows/${work.showId}#segment-${work.segmentId}`);
    const picker = ticked.getByRole("combobox", { name: "Of the version" });
    await expect(picker).toBeDisabled();
    await expect(picker).toHaveAccessibleDescription("It can move to another words version only while no row uses it. 1 row uses it.");
    const blocked = ticked.getByRole("button", { name: "Delete variant Ticked change" });
    await expect(blocked).toBeDisabled();
    await expect(blocked).toHaveAccessibleDescription(/^Variant "Ticked change" cannot be deleted\. 1 row ticks it:/);
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);

    await list.getByRole("button", { name: "Unused change" }).click();
    const free = page.getByRole("region", { name: "Variant Unused change" });
    await expect(free.getByText("used at no show")).toBeVisible();
    await expect(free.getByRole("combobox", { name: "Of the version" })).toBeEnabled();
    await free.getByRole("button", { name: "Delete variant Unused change" }).click();
    await expect(page.getByRole("region", { name: "Deleted: Unused change" })).toBeVisible();
    await page.getByRole("button", { name: "Review and save (1)" }).click();
    await page.getByRole("button", { name: "Save 1 change" }).click();
    await expect(page.getByRole("button", { name: "Review and save (0)" })).toBeVisible();
    expect(await query(`SELECT id FROM variants WHERE id = $1`, [unused])).toEqual([]);
  });

  test("?declare=1 opens the page with a new variant declared on the standard version, and leaves the address", async ({ page }) => {
    const work = await seedWork();
    await page.goto(`/admin/works/${work.workId}/lyrics?declare=1`);
    const panel = page.getByRole("region", { name: "Variant the new variant" });
    await expect(panel.getByRole("textbox", { name: "Name" })).toBeVisible();
    await expect(panel.getByRole("combobox", { name: "Of the version" })).toHaveValue(`ver-${work.book}`);
    await expect(page).toHaveURL(new RegExp(`/admin/works/${work.workId}/lyrics$`));
    await expect(page.getByRole("button", { name: "Review and save (1)" })).toBeVisible();
  });
});
