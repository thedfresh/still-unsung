import { randomBytes } from "node:crypto";
import { expect, test, type Page } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { checkPage, expectCleanHere } from "../support/public-page";
import { addNote, addSegment, addSet, addShow, entity, freeDate, listValue, row, songWorkKind } from "../support/show-builder";

// HSA-393: "Delete this show…" in the show editor's Show ⋯ menu. The review lists what goes with
// the show by kind and count; one save deletes it all; the show list says what went, with an Undo
// link to the change. A record outside the show that cites its recording holds it. Invented data only.

/** A show with a band, a place, a set with one row, a lineup entry, a recording and a note. */
async function seed() {
  const tag = randomBytes(4).toString("hex");
  const date = await freeDate();
  const bandName = `Invented Band ${tag}`;
  const bandId = await entity("BAND");
  await row("bands", ["id", "name"], [bandId, bandName]);
  const placeName = `Invented Hall ${tag}`;
  const placeId = await entity("PLACE");
  await row("places", ["id"], [placeId]);
  await row("place_names", ["id", "placeId", "name", "position"], [await entity("PLACE_NAME"), placeId, placeName, 1]);
  const showId = await addShow({ slug: `show-delete-${tag}`, ...date, bandId, placeId });
  const setId = await addSet(showId, await listValue("set_types", "name", `Set ${tag}`, { displayName: "First set" }));
  const workId = await entity("WORK");
  await row("works", ["id", "title", "workKindId"], [workId, `Wren ${tag}`, await songWorkKind()]);
  await addSegment(setId, "a", { workId });
  const personId = await entity("PERSON");
  await row("people", ["id", "name", "key"], [personId, `Heron ${tag}`, `show-delete-${tag}`]);
  await row("lineup_entries", ["id", "showId", "personId"], [await entity("LINEUP_ENTRY"), showId, personId]);
  const recordingId = await entity("RECORDING");
  await row("recordings", ["id", "showId"], [recordingId, showId]);
  await addNote(`A remark ${tag}`, false, showId);
  const iso = `${date.year}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;
  return { tag, showId, workId, recordingId, name: `the show of ${iso}, ${bandName}, ${placeName}` };
}

const showCount = async (showId: number) => (await query<{ n: number }>(`SELECT count(*)::int AS n FROM shows WHERE id = $1`, [showId]))[0].n;

/** Open the show's editor and its delete review from the Show ⋯ menu. */
async function openDelete(page: Page, showId: number) {
  await page.goto(`/admin/shows/${showId}`);
  await page.getByRole("button", { name: "More for the show" }).click();
  await page.getByRole("menuitem", { name: "Delete this show…" }).click();
  return page.getByRole("region", { name: "Delete this show" });
}

test.describe("deleting a show from the show editor (HSA-393)", () => {
  test.beforeEach(async ({ context, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "The admin editors run at desktop width; checkPage also checks the phone width.");
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("lists what goes, deletes the show in one save, says what went on the show list, and Undo brings it back", async ({ page }) => {
    const seeded = await seed();
    const review = await openDelete(page, seeded.showId);
    await expect(review).toContainText("These go with it, in the same save: 1 set, 1 row, 1 recording, 1 lineup entry, 1 note.");
    await expectCleanHere(page, "the show editor with the delete review open");

    await review.getByRole("button", { name: `Delete ${seeded.name}` }).click();
    await expect(page).toHaveURL(/\/admin\/shows\?deleted=\d+$/);
    await expect(page.getByRole("status").filter({ hasText: "Deleted" })).toContainText(`Deleted ${seeded.name}, with 1 set, 1 row, 1 recording, 1 lineup entry, 1 note.`);
    expect(await showCount(seeded.showId)).toBe(0);
    await checkPage(page, new URL(page.url()).pathname + new URL(page.url()).search);

    await page.getByRole("link", { name: `Undo the delete of ${seeded.name}` }).click();
    await expect(page).toHaveURL(/\/admin\/changes\/\d+\/undo$/);
    await page.getByRole("button", { name: "Confirm undo" }).click();
    await expect.poll(() => showCount(seeded.showId)).toBe(1);
  });

  test("refuses while a record outside the show cites its recording, and names where", async ({ page }) => {
    const seeded = await seed();
    await query(`INSERT INTO citations ("entityId", "recordingId", "updatedAt") VALUES ($1, $2, now())`, [seeded.workId, seeded.recordingId]);
    const review = await openDelete(page, seeded.showId);
    const title = seeded.name.charAt(0).toUpperCase() + seeded.name.slice(1);
    await expect(review.getByRole("alert")).toContainText(`${title} cannot be deleted: 1 citation names a recording of it (work "Wren ${seeded.tag}"). Remove it first.`);
    await expect(review.getByRole("button", { name: `Delete ${seeded.name}` })).toBeDisabled();
    await expectCleanHere(page, "the show editor with a refused delete");
    await review.getByRole("button", { name: "Keep the show" }).click();
    await expect(review).toBeHidden();
    expect(await showCount(seeded.showId)).toBe(1);
  });
});
