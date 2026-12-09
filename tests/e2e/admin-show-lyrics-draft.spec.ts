import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { expectCleanPage } from "../support/clean-page";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { addSetlist, addShow, entity, listValue, row, songWorkKind } from "../support/show-builder";

// HSA-373: one draft for a show and the lyric page opened from its row. Invented data only:
// "Test Song" and "Test Hall" with a random suffix, the words version "Book text" and the variant
// "Test change". The tests run at tablet and desktop widths.

/** A song whose words version "Book text" sings verse 1; the one row of a show on 1981-03-14 at "Test Hall" takes its words from it. */
async function seedSong() {
  const tag = randomBytes(4).toString("hex");
  const title = `Test Song ${tag}`;
  const work = await entity("WORK");
  await row("works", ["id", "title", "workKindId"], [work, title, await songWorkKind()]);
  const book = await entity("VERSION");
  await row("versions", ["id", "workId", "name"], [book, work, "Book text"]);
  const verse = await entity("PASSAGE");
  await row("passages", ["id", "workId", "label"], [verse, work, "verse 1"]);
  await row("version_passages", ["id", "versionId", "position", "passageId", "wording"], [await entity("VERSION_PASSAGE"), book, 1, verse, "line one of verse one"]);
  const placeId = await entity("PLACE");
  await row("places", ["id"], [placeId]);
  await row("place_names", ["id", "placeId", "name", "position"], [await entity("PLACE_NAME"), placeId, `Test Hall ${tag}`, 1]);
  const showId = await addShow({ slug: `lyrics-draft-${tag}`, year: 1981, month: 3, day: 14, placeId });
  const { segmentIds } = await addSetlist(showId, await listValue("set_types", "name", `Set ${tag}`, { displayName: "First set" }), [{ workId: work }]);
  await query(`UPDATE segments SET "wordsVersionId" = $1 WHERE id = $2`, [book, segmentIds[0]]);
  return { showId, work, book, segmentId: segmentIds[0], title, hall: `Test Hall ${tag}`, row: `segment 1 ${title}` };
}

const ticksOf = (segmentId: number) => query<{ name: string }>(`SELECT v.name FROM segment_variants t JOIN variants v ON v.id = t."variantId" WHERE t."segmentId" = $1`, [segmentId]);
const variantsOf = (versionId: number) => query<{ name: string }>(`SELECT name FROM variants WHERE "versionId" = $1 ORDER BY id`, [versionId]);

test.describe("one draft for a show and the lyric page opened from its row (HSA-373)", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("declares a variant from the row, goes back and ticks it, and saves show and lyrics as one change; both show after a reload", async ({ page }) => {
    const seeded = await seedSong();
    await page.goto(`/admin/shows/${seeded.showId}`);
    await page.getByRole("button", { name: `Details of ${seeded.row}` }).click();
    const variants = page.getByRole("region", { name: `Variants used on ${seeded.row}` });
    await expect(variants.getByText("The words version has no variants yet.")).toBeVisible();
    await expect(page.getByRole("link", { name: `Lyrics of ${seeded.title}` })).toHaveAttribute("href", `/admin/works/${seeded.work}/lyrics?show=${seeded.showId}&row=seg-${seeded.segmentId}`);

    // "+ Declare a variant ↗" opens the work's lyric page in the same tab, in the show's draft, with a new variant.
    await variants.getByRole("link", { name: "+ Declare a variant" }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/works/${seeded.work}/lyrics\\?show=${seeded.showId}&row=seg-${seeded.segmentId}`));
    const back = page.getByRole("navigation", { name: "Back to the show" }).getByRole("link");
    await expect(back).toHaveText(`← 1981-03-14 · ${seeded.hall} · set 1, row 1`);
    await page.getByRole("region", { name: "Variant the new variant" }).getByRole("textbox", { name: "Name" }).fill("Test change");
    await expect(page.getByText("Show's draft · 1 change not saved")).toBeVisible();
    await expectCleanPage(page);

    // Back to the show: the row is open, and the new variant is ready to tick.
    await back.click();
    await expect(page).toHaveURL(new RegExp(`/admin/shows/${seeded.showId}\\?row=seg-${seeded.segmentId}`));
    await expect(variants.getByText("new variant, made in this save")).toBeVisible();
    await variants.getByRole("checkbox", { name: "Test change" }).check();

    // One review lists the work's change and the show's change; one save stores both.
    await page.getByRole("region", { name: "Unsaved changes" }).getByRole("button", { name: "Review and save" }).click();
    await expect(page.getByText(`Lyrics of ${seeded.title}: Variant: Test change`).first()).toBeVisible();
    await expect(page.getByText("Variant used on segment 1: Test change").first()).toBeVisible();
    await page.getByRole("button", { name: /^Save \d+ changes?$/ }).click();
    await expect.poll(async () => await ticksOf(seeded.segmentId)).toEqual([{ name: "Test change" }]);
    expect(await variantsOf(seeded.book)).toEqual([{ name: "Test change" }]);
    const [changesets] = await query<{ n: number }>(`SELECT COUNT(DISTINCT "changesetId")::int AS n FROM changeset_items WHERE "tableName" IN ('variants', 'segment_variants') AND "recordId" IN (SELECT id FROM variants WHERE "versionId" = $1 UNION SELECT id FROM segment_variants WHERE "segmentId" = $2)`, [seeded.book, seeded.segmentId]);
    expect(changesets.n).toBe(1);

    // After a reload, the row ticks the stored variant and the lyric page lists it as used at one show.
    // The address still names the row, so it opens again.
    await page.reload();
    await expect(page.getByRole("button", { name: `Details of ${seeded.row}`, exact: true })).toHaveAttribute("aria-expanded", "true");
    await expect(variants.getByRole("checkbox", { name: "Test change" })).toBeChecked();
    await expect(variants.getByText("new variant, made in this save")).toHaveCount(0);
    await page.goto(`/admin/works/${seeded.work}/lyrics`);
    await expect(page.getByRole("region", { name: "Variants of Book text" }).getByRole("button", { name: "Test change" })).toBeVisible();
  });

  test("a draft of the lyric page on its own is not lost: opened from the row, the page offers to carry it into the show's draft", async ({ page }) => {
    const seeded = await seedSong();
    await page.goto(`/admin/works/${seeded.work}/lyrics?declare=1`);
    await page.getByRole("region", { name: "Variant the new variant" }).getByRole("textbox", { name: "Name" }).fill("Test change");
    // Wait for the keep of the name, not only of the declare: the next goto loads a new document, so a keep not yet sent is lost.
    await expect.poll(async () => (await query(`SELECT id FROM drafts WHERE kind = 'lyrics' AND "recordKey" = $1 AND body::text LIKE '%Test change%'`, [String(seeded.work)])).length).toBe(1);

    await page.goto(`/admin/works/${seeded.work}/lyrics?show=${seeded.showId}&row=seg-${seeded.segmentId}`);
    await expect(page.getByText("This work also has a draft from its lyric page on its own, with 1 change.")).toBeVisible();
    await page.getByRole("button", { name: "Carry it into the show's draft" }).click();
    await expect(page.getByRole("button", { name: "Carry it into the show's draft" })).toHaveCount(0);
    await expect(page.getByText("Show's draft · 1 change not saved")).toBeVisible();
    await expect.poll(async () => (await query(`SELECT id FROM drafts WHERE kind = 'lyrics' AND "recordKey" = $1`, [String(seeded.work)])).length).toBe(0);

    // The show's draft holds it now: the row can tick it.
    await page.getByRole("navigation", { name: "Back to the show" }).getByRole("link").click();
    await expect(page.getByRole("region", { name: `Variants used on ${seeded.row}` }).getByRole("checkbox", { name: "Test change" })).toBeVisible();
  });

  test("the links between the row and the lyric page open in the same tab only, even with a modifier or middle click", async ({ page, context }) => {
    const seeded = await seedSong();
    // Each click leaves the page, so the link is gone after it: open the show again for each.
    for (const click of [{ modifiers: ["ControlOrMeta" as const] }, { button: "middle" as const }]) {
      await page.goto(`/admin/shows/${seeded.showId}`);
      await page.getByRole("button", { name: `Details of ${seeded.row}` }).click();
      await page.getByRole("link", { name: `Lyrics of ${seeded.title}` }).click(click);
      await expect(page).toHaveURL(new RegExp(`/admin/works/${seeded.work}/lyrics\\?show=`));
      expect(context.pages()).toHaveLength(1);
    }
  });

  test("a keep that fails leaves the page on the show, and the editor says the draft was not kept", async ({ page }) => {
    const seeded = await seedSong();
    await page.goto(`/admin/shows/${seeded.showId}`);
    await page.getByRole("button", { name: `Details of ${seeded.row}` }).click();
    // Every Server Action call fails, as when the network drops (the pattern of admin-drafts.spec.ts).
    let refused = 0;
    await page.route(`**/admin/shows/${seeded.showId}*`, (route) => {
      if (!route.request().headers()["next-action"]) return route.continue();
      refused += 1;
      return route.abort();
    });
    await page.getByRole("region", { name: "The show", exact: true }).getByRole("checkbox", { name: /^Public/ }).uncheck();
    await expect(page.getByText("Your draft could not be kept on the server.")).toBeVisible();

    // The link asks the server to keep the draft again; the answer is no, so the page stays.
    const before = refused;
    await page.getByRole("link", { name: `Lyrics of ${seeded.title}` }).click();
    await expect.poll(() => refused).toBeGreaterThan(before);
    await expect(page.getByText("Your draft could not be kept on the server.")).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/admin/shows/${seeded.showId}`));
    expect(page.url()).not.toContain("/lyrics");
  });

  test("a carry-in whose keep fails leaves the page's own draft in place and says so", async ({ page }) => {
    const seeded = await seedSong();
    const standalone = async () => (await query(`SELECT id FROM drafts WHERE kind = 'lyrics' AND "recordKey" = $1`, [String(seeded.work)])).length;
    await page.goto(`/admin/works/${seeded.work}/lyrics?declare=1`);
    await page.getByRole("region", { name: "Variant the new variant" }).getByRole("textbox", { name: "Name" }).fill("Test change");
    await expect.poll(standalone).toBe(1);

    await page.goto(`/admin/works/${seeded.work}/lyrics?show=${seeded.showId}&row=seg-${seeded.segmentId}`);
    await expect(page.getByText("This work also has a draft from its lyric page on its own, with 1 change.")).toBeVisible();
    // Every Server Action call fails, so the show's draft cannot take the change.
    await page.route("**/admin/works/**", (route) => (route.request().headers()["next-action"] ? route.abort() : route.continue()));
    await page.getByRole("button", { name: "Carry it into the show's draft" }).click();
    await expect(page.getByText("The lyric page's own draft could not be changed. Try again.")).toBeVisible();
    // The page's own draft stays, and the notice still offers the choice.
    await expect(page.getByRole("button", { name: "Carry it into the show's draft" })).toBeVisible();
    expect(await standalone()).toBe(1);
  });

  test("a show change with an error blocks the save on the lyric page, and the page says to go back to the show", async ({ page }) => {
    const seeded = await seedSong();
    await page.goto(`/admin/shows/${seeded.showId}`);
    // A date that is not valid makes a show change with an error.
    await page.getByRole("region", { name: "The show", exact: true }).getByRole("textbox", { name: "Date", exact: true }).fill("1981-13");
    await page.getByRole("button", { name: `Details of ${seeded.row}` }).click();
    await page.getByRole("region", { name: `Variants used on ${seeded.row}` }).getByRole("link", { name: "+ Declare a variant" }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/works/${seeded.work}/lyrics\\?show=`));
    await page.getByRole("region", { name: "Variant the new variant" }).getByRole("textbox", { name: "Name" }).fill("Test change");

    await page.getByRole("button", { name: "Review and save" }).click();
    await expect(page.getByText("Go back to the show to fix or untick it.")).toBeVisible();
    await expect(page.getByRole("button", { name: /^Save \d+ changes?$/ })).toHaveCount(0);
  });
});
