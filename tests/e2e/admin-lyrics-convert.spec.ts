import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { entity, seedBookText, WCAG } from "../support/lyric-work-seed";

// HSA-374: a rendition becomes a variant from the rail's ⋯ on the lyric page, in one save with
// one Undo. Invented data only: "Test Song" with a random suffix, "Test change", and
// "line one of verse 2".

/** A work whose standard version "Book text" sings verse 1, verse 2 and verse 3; its row is of the work and names no words version yet. */
async function seedWork() {
  const seeded = await seedBookText();
  await query(`UPDATE segments SET "workId" = $1, "wordsVersionId" = NULL WHERE id = $2`, [seeded.workId, seeded.segmentId]);
  return seeded;
}

/** A rendition of verse 2 on the row. */
async function addRendition(segmentId: number, passageId: number, description: string | null = "sings verse 2 another way") {
  const id = await entity("RENDITION");
  await query(`INSERT INTO renditions (id, "segmentId", "passageId", change, description, wording, "updatedAt") VALUES ($1, $2, $3, 'CHANGED', $4, $5, now())`, [
    id,
    segmentId,
    passageId,
    description,
    "line one of verse 2, changed",
  ]);
  return id;
}

/** A variant "Test change" of the book text that changes verse 2. */
async function seedVariant(work: Awaited<ReturnType<typeof seedWork>>) {
  const variantId = await entity("VARIANT");
  await query(`INSERT INTO variants (id, "versionId", name, "updatedAt") VALUES ($1, $2, 'Test change', now())`, [variantId, work.book]);
  await query(`INSERT INTO variant_passages (id, "variantId", "passageId", change, wording, "updatedAt") VALUES ($1, $2, $3, 'CHANGED', 'line one of verse 2, changed', now())`, [
    await entity("VARIANT_PASSAGE"),
    variantId,
    work.passages[1],
  ]);
  return variantId;
}

const renditionsOf = (segmentId: number) => query<{ id: number }>(`SELECT id FROM renditions WHERE "segmentId" = $1`, [segmentId]);

test.describe("a rendition made a variant on the lyric page", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("the form opens filled in; the save makes the variant, ticks it and removes the rendition; Undo brings the rendition back", async ({ page }) => {
    const work = await seedWork();
    await query(`UPDATE segments SET "wordsVersionId" = $1 WHERE id = $2`, [work.book, work.segmentId]);
    await addRendition(work.segmentId, work.passages[1]);
    await page.goto(`/admin/works/${work.workId}/lyrics`);

    const renditions = page.getByRole("region", { name: "Renditions, by show date" });
    await renditions.getByRole("button", { name: /^More for the rendition / }).click();
    await page.getByRole("menuitem", { name: "Make a variant…" }).click();
    const form = page.getByRole("region", { name: "Make a variant from this rendition" });
    await expect(form.getByText("Of the version: Book text")).toBeVisible();
    await expect(form.getByRole("textbox", { name: "Description" })).toHaveValue("sings verse 2 another way");
    const taken = form.getByRole("definition");
    await expect(taken.filter({ hasText: "verse 2" }).first()).toBeVisible();
    await expect(taken.filter({ hasText: "line one of verse 2, changed" })).toBeVisible();
    await form.getByRole("textbox", { name: "Name" }).fill("Test change");
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);

    await form.getByRole("button", { name: "Make the variant" }).click();
    await expect(renditions.getByText("No rendition yet.")).toBeVisible();
    const variants = page.getByRole("region", { name: "Variants of Book text" });
    await expect(variants.getByRole("button", { name: "Test change" }).first()).toBeVisible();
    const stored = await query<{ name: string; description: string; change: string; wording: string; ticks: string }>(
      `SELECT v.name, v.description, vp.change::text AS change, vp.wording, (SELECT count(*) FROM segment_variants t WHERE t."variantId" = v.id)::text AS ticks
       FROM variants v JOIN variant_passages vp ON vp."variantId" = v.id WHERE v."versionId" = $1`,
      [work.book],
    );
    expect(stored).toEqual([{ name: "Test change", description: "sings verse 2 another way", change: "CHANGED", wording: "line one of verse 2, changed", ticks: "1" }]);
    expect(await renditionsOf(work.segmentId)).toEqual([]);

    // One Undo in History brings the rendition back and takes the variant away.
    await page.getByRole("tab", { name: "History" }).click();
    await page.getByRole("button", { name: /^Undo change \d+$/ }).first().click();
    await expect(page).toHaveURL(/\/admin\/changes\/\d+\/undo$/);
    await page.getByRole("button", { name: "Confirm undo" }).click();
    await expect.poll(async () => (await renditionsOf(work.segmentId)).length).toBe(1);
    expect(await query(`SELECT id FROM variants WHERE "versionId" = $1`, [work.book])).toEqual([]);
  });

  test("a row with no words version chooses one; an existing variant of the same passage is used instead", async ({ page }) => {
    const work = await seedWork();
    const variantId = await seedVariant(work);
    // Only parts that move (its words match the variant's): nothing is lost.
    await addRendition(work.segmentId, work.passages[1], null);
    await page.goto(`/admin/works/${work.workId}/lyrics`);

    await page.getByRole("region", { name: "Renditions, by show date" }).getByRole("button", { name: /^More for the rendition / }).click();
    await page.getByRole("menuitem", { name: "Make a variant…" }).click();
    const form = page.getByRole("region", { name: "Make a variant from this rendition" });
    await expect(form.getByText("The row names no words version.")).toBeVisible();
    await form.getByRole("combobox", { name: "Words version" }).selectOption({ label: "Book text" });
    await form.getByRole("button", { name: 'Use variant "Test change" instead' }).click();
    await expect(form.getByText('Uses the variant "Test change".')).toBeVisible();
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);

    await form.getByRole("button", { name: 'Tick "Test change" and remove the rendition' }).click();
    await expect(page.getByRole("region", { name: "Renditions, by show date" }).getByText("No rendition yet.")).toBeVisible();
    const [row] = await query<{ wordsVersionId: number }>(`SELECT "wordsVersionId" FROM segments WHERE id = $1`, [work.segmentId]);
    expect(row.wordsVersionId).toBe(work.book);
    expect(await query(`SELECT "variantId" FROM segment_variants WHERE "segmentId" = $1`, [work.segmentId])).toEqual([{ variantId }]);
    expect(await query(`SELECT id FROM variants WHERE "versionId" = $1`, [work.book])).toEqual([{ id: variantId }]);
    expect(await renditionsOf(work.segmentId)).toEqual([]);
  });

  test("an existing variant that would lose the rendition's description is refused, with no button", async ({ page }) => {
    const work = await seedWork();
    await seedVariant(work);
    const renditionId = await addRendition(work.segmentId, work.passages[1]);
    await page.goto(`/admin/works/${work.workId}/lyrics`);

    await page.getByRole("region", { name: "Renditions, by show date" }).getByRole("button", { name: /^More for the rendition / }).click();
    await page.getByRole("menuitem", { name: "Make a variant…" }).click();
    const form = page.getByRole("region", { name: "Make a variant from this rendition" });
    await form.getByRole("combobox", { name: "Words version" }).selectOption({ label: "Book text" });
    await expect(form.getByText(/would lose its description of the rendition/)).toBeVisible();
    await expect(form.getByText(/"Make a new variant" keeps them/)).toBeVisible();
    await expect(form.getByRole("button", { name: 'Use variant "Test change" instead' })).toHaveCount(0);
    expect((await renditionsOf(work.segmentId)).map((r) => r.id)).toEqual([renditionId]);
  });
});

