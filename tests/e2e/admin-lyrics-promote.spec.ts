import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { entity, seedBookText, WCAG } from "../support/lyric-work-seed";

// HSA-376: promote variants into a new version on the lyric page, in three steps, saved on its
// own with one Undo. Invented data only: "Test Song" with a random suffix, "Book text", the
// variants "Test change one" to "Test change three", and "line one of verse 1".

/**
 * The book text with three variants, one for each verse, and six rows of the work in the seeded
 * show's set (rows 4 to 9): four tick all three variants, row 8 ticks the first two, row 9 the
 * first only. The show has one recording.
 */
async function seedPromotion() {
  const work = await seedBookText();
  const variants: number[] = [];
  for (const [i, name] of ["Test change one", "Test change two", "Test change three"].entries()) {
    const id = await entity("VARIANT");
    await query(`INSERT INTO variants (id, "versionId", name, "updatedAt") VALUES ($1, $2, $3, now())`, [id, work.book, name]);
    await query(`INSERT INTO variant_passages (id, "variantId", "passageId", change, wording, "updatedAt") VALUES ($1, $2, $3, 'CHANGED', $4, now())`, [
      await entity("VARIANT_PASSAGE"),
      id,
      work.passages[i],
      `line one of verse ${i + 1}, changed`,
    ]);
    variants.push(id);
  }
  const [{ setId }] = await query<{ setId: number }>(`SELECT "setId" FROM segments WHERE id = $1`, [work.segmentId]);
  const rows: number[] = [];
  for (const [i, ticks] of [variants, variants, variants, variants, variants.slice(0, 2), variants.slice(0, 1)].entries()) {
    const id = await entity("SEGMENT");
    await query(`INSERT INTO segments (id, "setId", "sortKey", "workId", "wordsVersionId", "updatedAt") VALUES ($1, $2, $3, $4, $5, now())`, [id, setId, `d${i}`, work.workId, work.book]);
    for (const variantId of ticks) await query(`INSERT INTO segment_variants (id, "segmentId", "variantId") VALUES ($1, $2, $3)`, [await entity("SEGMENT_VARIANT"), id, variantId]);
    rows.push(id);
  }
  const recordingId = await entity("RECORDING");
  await query(`INSERT INTO recordings (id, "showId", "updatedAt") VALUES ($1, $2, now())`, [recordingId, work.showId]);
  return { ...work, variants, rows, recordingId };
}

type Seeded = Awaited<ReturnType<typeof seedPromotion>>;

/**
 * The book text with three variants that clash and leave out: "Test clash a" and "Test clash b"
 * give verse 1 different words, "Test no verse 3" leaves verse 3 out. One row ticks all three; two
 * rows tick the first two only, so each needs a rendition at verse 3 to move.
 */
async function seedClash() {
  const work = await seedBookText();
  const variants: number[] = [];
  const add = async (name: string, passageId: number, change: "CHANGED" | "LEFT_OUT", wording: string | null) => {
    const id = await entity("VARIANT");
    await query(`INSERT INTO variants (id, "versionId", name, "updatedAt") VALUES ($1, $2, $3, now())`, [id, work.book, name]);
    await query(`INSERT INTO variant_passages (id, "variantId", "passageId", change, wording, "updatedAt") VALUES ($1, $2, $3, $4::"PassageChange", $5, now())`, [await entity("VARIANT_PASSAGE"), id, passageId, change, wording]);
    variants.push(id);
  };
  await add("Test clash a", work.passages[0], "CHANGED", "line one of verse 1, as a");
  await add("Test clash b", work.passages[0], "CHANGED", "line one of verse 1, as b");
  await add("Test no verse 3", work.passages[2], "LEFT_OUT", null);
  const [{ setId }] = await query<{ setId: number }>(`SELECT "setId" FROM segments WHERE id = $1`, [work.segmentId]);
  const rows: number[] = [];
  for (const [i, ticks] of [variants, variants.slice(0, 2), variants.slice(0, 2)].entries()) {
    const id = await entity("SEGMENT");
    await query(`INSERT INTO segments (id, "setId", "sortKey", "workId", "wordsVersionId", "updatedAt") VALUES ($1, $2, $3, $4, $5, now())`, [id, setId, `d${i}`, work.workId, work.book]);
    for (const variantId of ticks) await query(`INSERT INTO segment_variants (id, "segmentId", "variantId") VALUES ($1, $2, $3)`, [await entity("SEGMENT_VARIANT"), id, variantId]);
    rows.push(id);
  }
  return { ...work, variants, rows };
}

const versionsOf = (workId: number) => query<{ id: number; name: string }>(`SELECT id, name FROM versions WHERE "workId" = $1 ORDER BY id`, [workId]);
const wordsVersions = (rows: number[]) => query<{ id: number; wordsVersionId: number }>(`SELECT id, "wordsVersionId" FROM segments WHERE id = ANY($1) ORDER BY "sortKey"`, [rows]);

/** Step 1: tick the three variants of the book text and open step 2. */
async function tickAndStart(page: import("@playwright/test").Page) {
  for (const name of ["Test change one", "Test change two", "Test change three"]) await page.getByRole("checkbox", { name: `Tick ${name}` }).check();
  const bar = page.getByRole("toolbar", { name: "Ticked variants" });
  await expect(bar.getByText("3 ticked · 4 rows tick all 3 · 2 rows tick only some")).toBeVisible();
  await bar.getByRole("button", { name: "Make a version from these…" }).click();
  return page.getByRole("region", { name: "New version of the words, from 3 variants" });
}

test.describe("a version made from variants on the lyric page", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("tick, make the version, move one partial row with its rendition, save; the rows show after a reload, and one Undo reverses it all", async ({ page }) => {
    const seeded: Seeded = await seedPromotion();
    await page.goto(`/admin/works/${seeded.workId}/lyrics`);
    await expect(page.getByRole("list", { name: "Variants of Book text" }).getByRole("listitem").filter({ hasText: "Test change three" }).getByText("· used at 1 show")).toBeVisible();

    // Step 2: the new version, filled from the book text with the three changes, listed on the left as new.
    const version = await tickAndStart(page);
    await version.getByRole("textbox", { name: "Name (needed)" }).fill("Later words");
    await expect(page.getByText("Later words (new)")).toBeVisible();
    const place1 = version.getByRole("listitem", { name: "Place 1: verse 1" });
    await expect(place1.getByRole("textbox", { name: "Place 1: words" })).toHaveValue("line one of verse 1, changed");
    await expect(place1.getByText('changed by the variant "Test change one"')).toBeVisible();
    await place1.getByRole("textbox", { name: "Place 1: words" }).fill("line one of verse 1, changed again");
    await expect(place1.getByText("edited", { exact: true })).toBeVisible();
    await expect(version.getByRole("checkbox", { name: "Make this the standard version" })).not.toBeChecked();
    await expect(version.getByRole("table", { name: "The variants this version takes in" }).getByRole("row")).toHaveCount(4);
    // The recording of the rows' show is suggested; × removes it, and it can be cited again.
    const cited = version.getByRole("list", { name: "Recordings cited" });
    await expect(cited.getByRole("listitem")).toHaveCount(1);
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
    await version.getByRole("button", { name: "Next: review the rows" }).click();

    // Step 3: four rows move; two tick only some, and each stays unless moved.
    const review = page.getByRole("dialog", { name: "Review and save the new version" });
    await expect(review.getByRole("heading", { name: "4 rows will move to it" })).toBeVisible();
    await expect(review.getByRole("list", { name: "Rows that move" }).getByRole("link")).toHaveCount(4);
    await expect(review.getByRole("heading", { name: "2 rows tick only some" })).toBeVisible();
    const row8 = review.getByRole("list", { name: "Rows that tick only some" }).getByRole("listitem").filter({ hasText: "set 1, row 8" });
    await expect(row8.getByRole("radio", { name: "Leave it on Book text" })).toBeChecked();
    await row8.getByRole("radio", { name: "Move it" }).check();
    const save = review.getByRole("button", { name: "Save", exact: true });
    await expect(save).toBeDisabled();
    await row8.getByRole("textbox", { name: /^Rendition at verse 3/ }).fill("sang the old verse 3");
    await expect(save).toBeEnabled();
    await expect(review.getByText("~ 5 rows move to it: the 4 that tick all, and 1 by your choice")).toBeVisible();
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
    await save.click();

    // Saved: the flow closes, so a second click cannot make a second version.
    await expect(review).toBeHidden();
    await expect(page.getByRole("toolbar", { name: "Ticked variants" })).toHaveCount(0);

    // The five rows point at the new version, row 9 stays, and row 8 has its rendition.
    await expect.poll(async () => (await versionsOf(seeded.workId)).map((v) => v.name)).toEqual(["Book text", "Later words"]);
    const made = (await versionsOf(seeded.workId))[1].id;
    expect((await wordsVersions(seeded.rows)).map((r) => r.wordsVersionId)).toEqual([made, made, made, made, made, seeded.book]);
    expect(await query(`SELECT description FROM renditions WHERE "segmentId" = $1`, [seeded.rows[4]])).toEqual([{ description: "sang the old verse 3" }]);
    expect(await query(`SELECT wording FROM version_passages WHERE "versionId" = $1 ORDER BY position`, [made])).toEqual([
      { wording: "line one of verse 1, changed again" },
      { wording: "line one of verse 2, changed" },
      { wording: "line one of verse 3, changed" },
    ]);

    // After a reload: the variants stay on the book text, only row 9 still ticks the first; History has one entry.
    await page.reload();
    const variants = page.getByRole("list", { name: "Variants of Book text" });
    await expect(variants.getByRole("listitem").filter({ hasText: "Test change one" }).getByText("· used at 1 show")).toBeVisible();
    await expect(variants.getByRole("listitem").filter({ hasText: "Test change two" }).getByText("· used at no show")).toBeVisible();
    await page.getByRole("button", { name: "Later words", exact: true }).click();
    await expect(page.getByRole("heading", { level: 2, name: "Later words", exact: true })).toBeVisible();
    await page.getByRole("tab", { name: "History" }).click();
    // The History tab lists the change once. (The version's own panel also lists it, with its own Undo.)
    const undo = page.getByRole("tabpanel").getByRole("button", { name: /^Undo change \d+$/ });
    await expect(undo).toHaveCount(1);
    await undo.click();
    await expect(page).toHaveURL(/\/admin\/changes\/\d+\/undo$/);
    await page.getByRole("button", { name: "Confirm undo" }).click();
    await expect.poll(async () => (await versionsOf(seeded.workId)).map((v) => v.name)).toEqual(["Book text"]);
    expect((await wordsVersions(seeded.rows)).map((r) => r.wordsVersionId)).toEqual(Array(6).fill(seeded.book));
    expect(await query(`SELECT id FROM renditions WHERE "segmentId" = $1`, [seeded.rows[4]])).toEqual([]);
    const [ticks] = await query<{ n: number }>(`SELECT count(*)::int AS n FROM segment_variants WHERE "segmentId" = ANY($1)`, [seeded.rows]);
    expect(ticks.n).toBe(4 * 3 + 2 + 1);
  });

  test("opened from a show, the promotion saves on its own and goes back to the show, whose unsaved edit stays in its draft", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "The show editor's draft runs at desktop width here; the tablet layout has its own tests.");
    const seeded: Seeded = await seedPromotion();
    const tag = seeded.title.split(" ").at(-1);
    // An unsaved edit of the show, kept in its draft.
    await page.goto(`/admin/shows/${seeded.showId}`);
    await page.getByRole("region", { name: "The show", exact: true }).getByRole("textbox", { name: /^Event/ }).fill(`Test Folk Festival ${tag}`);
    const showChoice = async () => JSON.stringify(((await query<{ body: { choice?: unknown } }>(`SELECT body FROM drafts WHERE kind = 'show' AND "recordKey" = $1`, [String(seeded.showId)]))[0]?.body ?? {}).choice ?? null);
    const showDraft = async () => JSON.stringify((await query<{ body: unknown }>(`SELECT body FROM drafts WHERE kind = 'show' AND "recordKey" = $1`, [String(seeded.showId)]))[0]?.body ?? null);
    await expect.poll(showDraft).toContain(`Test Folk Festival ${tag}`);

    await page.goto(`/admin/works/${seeded.workId}/lyrics?show=${seeded.showId}&row=seg-${seeded.rows[0]}`);
    await expect(page.getByRole("navigation", { name: "Back to the show" })).toBeVisible();
    const version = await tickAndStart(page);
    await version.getByRole("textbox", { name: "Name (needed)" }).fill("Later words");
    await version.getByRole("button", { name: "Next: review the rows" }).click();
    const review = page.getByRole("dialog", { name: "Review and save the new version" });
    await expect(review.getByText(/The show's changes stay in its draft, unsaved/)).toBeVisible();
    // The promotion has its own evidence: choosing it here leaves the show draft's choice as it was.
    const choiceBefore = await showChoice();
    await review.getByRole("radio", { name: "A source, a recording or a contributor" }).check();
    await review.getByLabel("Kind").selectOption("recording");
    await review.getByLabel("Recording ID").fill(String(seeded.recordingId));
    expect(await showChoice()).toBe(choiceBefore);
    await review.getByRole("button", { name: "Save", exact: true }).click();

    // Back on the show: the promotion is saved, and the show's edit is still in its draft, not saved.
    await expect(page).toHaveURL(new RegExp(`/admin/shows/${seeded.showId}`));
    await expect.poll(async () => (await versionsOf(seeded.workId)).map((v) => v.name)).toEqual(["Book text", "Later words"]);
    expect(await showDraft()).toContain(`Test Folk Festival ${tag}`);
    expect(await showChoice()).toBe(choiceBefore);
    expect(await query(`SELECT "eventName" FROM shows WHERE id = $1`, [seeded.showId])).toEqual([{ eventName: null }]);
  });

  test("a clash needs one text, a left-out place is struck through, and Move all and Leave all set every partial row", async ({ page }) => {
    const seeded = await seedClash();
    await page.goto(`/admin/works/${seeded.workId}/lyrics`);
    for (const name of ["Test clash a", "Test clash b", "Test no verse 3"]) await page.getByRole("checkbox", { name: `Tick ${name}` }).check();
    await page.getByRole("toolbar", { name: "Ticked variants" }).getByRole("button", { name: "Make a version from these…" }).click();
    const version = page.getByRole("region", { name: "New version of the words, from 3 variants" });
    await version.getByRole("textbox", { name: "Name (needed)" }).fill("Clash words");
    const next = version.getByRole("button", { name: "Next: review the rows" });

    // Two variants give verse 1 different words: Next waits for one text; an empty text does not count.
    const place1 = version.getByRole("listitem", { name: "Place 1: verse 1" });
    await expect(place1.getByText("The variants give verse 1 different words. Give one text for the new version.")).toBeVisible();
    await expect(next).toBeDisabled();
    await place1.getByRole("button", { name: 'Use the words of "Test clash b"' }).click();
    await expect(place1.getByRole("textbox", { name: "Place 1: words" })).toHaveValue("line one of verse 1, as b");
    await expect(next).toBeEnabled();
    await place1.getByRole("textbox", { name: "Place 1: words" }).fill("");
    await expect(next).toBeDisabled();
    await place1.getByRole("textbox", { name: "Place 1: words" }).fill("line one of verse 1, one text");
    await expect(next).toBeEnabled();

    // Verse 3 is left out: struck through, with the variant that leaves it out, and no place for it.
    const out = version.getByRole("listitem", { name: "Left out: verse 3" });
    await expect(out.locator("del")).toHaveText("verse 3");
    await expect(out.getByText('left out by the variant "Test no verse 3"')).toBeVisible();
    await next.click();

    // Review: one row moves; two tick only some. "Move all" and "Leave all" set both.
    const review = page.getByRole("dialog", { name: "Review and save the new version" });
    await expect(review.getByRole("heading", { name: "1 row will move to it" })).toBeVisible();
    const partial = review.getByRole("list", { name: "Rows that tick only some" });
    const save = review.getByRole("button", { name: "Save", exact: true });
    await review.getByRole("button", { name: "Move all" }).click();
    await expect(partial.getByRole("radio", { name: "Move it" })).toHaveCount(2);
    for (const radio of await partial.getByRole("radio", { name: "Move it" }).all()) await expect(radio).toBeChecked();
    await expect(save).toBeDisabled();
    await review.getByRole("button", { name: "Leave all" }).click();
    for (const radio of await partial.getByRole("radio", { name: "Leave it on Book text" }).all()) await expect(radio).toBeChecked();
    await expect(save).toBeEnabled();
    await review.getByRole("button", { name: "Move all" }).click();
    for (const box of await partial.getByRole("textbox", { name: /^Rendition at verse 3/ }).all()) await box.fill("sang the old verse 3");
    await expect(save).toBeEnabled();
    await save.click();
    await expect(review).toBeHidden();

    // Saved: every row moved, the new version has two places with the one text, and each moved row has its rendition.
    await expect.poll(async () => (await versionsOf(seeded.workId)).map((v) => v.name)).toEqual(["Book text", "Clash words"]);
    const made = (await versionsOf(seeded.workId))[1].id;
    expect((await wordsVersions(seeded.rows)).map((r) => r.wordsVersionId)).toEqual([made, made, made]);
    expect(await query(`SELECT wording FROM version_passages WHERE "versionId" = $1 ORDER BY position`, [made])).toEqual([{ wording: "line one of verse 1, one text" }, { wording: "line one of verse 2" }]);
    expect(await query(`SELECT description FROM renditions WHERE "segmentId" = ANY($1)`, [seeded.rows])).toEqual([{ description: "sang the old verse 3" }, { description: "sang the old verse 3" }]);
  });
});
