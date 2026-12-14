import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { waitForHydration } from "../support/hydrated";
import { seedBookText, seedLyricWork } from "../support/lyric-work-seed";
import { openGroup, saveFrameDraft, seedPlace } from "../support/record-editor-e2e";
import { entity, listValue, showTypeId } from "../support/show-builder";

// HSA-513: every picker of the admin draws the one picker line. A passage is picked on it, and a
// credit and a recording's taper make a new person with "+ New". The picker's rules are in record-picker.test.tsx and
// choice-picker.test.tsx; the save of a new person in tests/db/new-person.test.ts. Invented data only.

test.describe("the picker line", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("picks the passage of a place on the lyric page", async ({ page }) => {
    const work = await seedBookText();
    await page.goto(`/admin/works/${work.workId}/lyrics`);
    // Part 3 sings verse 3; it becomes a repeat of verse 2. (A pick that changes the order of first
    // use makes the page propose new labels, so this one keeps every label.)
    const line = page.locator('[data-picker="passage of part 3"]');
    await expect(line).toContainText("verse 3");

    const find = line.getByRole("button", { name: "Find passage of part 3" });
    // A click before the page hydrates is lost: wait until the button is live.
    await waitForHydration(find);
    await find.click();
    // The search opens in place with the cursor in it, and lists every passage before any typing.
    const search = line.getByRole("combobox", { name: "Search passage of part 3" });
    await expect(search).toBeFocused();
    const list = line.getByRole("listbox", { name: "Matching passage of part 3" });
    await expect(list.getByRole("option")).toHaveCount(4);
    await search.fill("2");
    await list.getByRole("option", { name: /^verse 2/ }).click();

    // The line shows the pick, the focus is back on its button, and the draft holds the change.
    await expect(find).toBeFocused();
    await expect(line).toContainText("verse 2");
    // The one save bar at the foot holds the change (HSA-516).
    const bar = page.getByRole("region", { name: "Unsaved changes" });
    await expect(bar).toBeVisible();
    await expect(bar.getByRole("button", { name: "Review and save" })).toBeEnabled();
  });

  test("a credit makes a new person with + New, saved with the credit", async ({ page }) => {
    const work = await seedLyricWork();
    // A credit needs a role; the new credit takes the first one.
    await listValue("credit_roles", "name", "words");
    const name = `Invented Lyricist ${randomBytes(4).toString("hex")}`;
    await page.goto(`/admin/works/${work.workId}`);
    await openGroup(page, "Credits");

    const add = page.getByRole("button", { name: "Add a credit" });
    await waitForHydration(add);
    await add.click();
    await page.getByRole("button", { name: /^Find person of credit \d+$/ }).last().click();
    await page.getByRole("combobox", { name: /^Search person of credit \d+ by name$/ }).fill(name);
    await page.getByRole("option", { name: `+ New person: ${name}` }).click();
    await expect(page.getByText(`${name} (new person)`)).toBeVisible();

    // The new person and the credit are two changes of one save. Wait for the bar to say the save
    // is done before the database is read (HSA-542).
    await saveFrameDraft(page);
    await page.getByRole("dialog", { name: "Review the changes" }).getByRole("button", { name: "Save 2 changes" }).click();
    await expect(page.getByRole("region", { name: "Unsaved changes" })).toContainText("No unsaved changes");
    await expect
      .poll(async () => (await query<{ name: string }>(`SELECT p.name FROM credits c JOIN people p ON p.id = c."personId" WHERE c."workId" = $1`, [work.workId])).map((row) => row.name))
      .toContain(name);
  });

  test("a place's Inside makes a new place with + New, saved with the place (HSA-515)", async ({ page }) => {
    const tag = randomBytes(4).toString("hex");
    const id = await seedPlace(`Invented Hall ${tag}`);
    const parent = `Invented County ${tag}`;
    await page.goto(`/admin/places/${id}`);
    await openGroup(page, "The place");

    const find = page.getByRole("button", { name: "Find inside" });
    await waitForHydration(find);
    await find.click();
    await page.getByRole("combobox", { name: "Search inside by name" }).fill(parent);
    await page.getByRole("option", { name: `+ New place: ${parent}` }).click();
    await expect(page.getByText(`${parent} (new place)`)).toBeVisible();

    // The new place and the place's change are one save; a save that makes a record opens the review.
    await saveFrameDraft(page);
    await page.getByRole("dialog", { name: "Review the changes" }).getByRole("button", { name: /^Save \d+ changes?$/ }).click();
    await expect(page.getByRole("region", { name: "Unsaved changes" })).toContainText("No unsaved changes");
    await expect
      .poll(async () => (await query<{ name: string }>(`SELECT n.name FROM places p JOIN place_names n ON n."placeId" = p."parentId" WHERE p.id = $1`, [id])).map((row) => row.name))
      .toEqual([parent]);
    await expect(page.getByRole("link", { name: parent, exact: true })).toBeVisible();
  });

  test("a recording's taper in a show makes a new person with + New; after the save and a reload the person exists once", async ({ page }) => {
    const tag = randomBytes(4).toString("hex");
    const name = `Invented Taper ${tag}`;
    const typeId = await showTypeId();
    const showId = await entity("SHOW");
    await query(`INSERT INTO shows (id, "dateYear", "showTypeId", "updatedAt") VALUES ($1, 1979, $2, now())`, [showId, typeId]);
    const recordingId = await entity("RECORDING");
    await query(`INSERT INTO recordings (id, "showId", "updatedAt") VALUES ($1, $2, now())`, [recordingId, showId]);

    await page.goto(`/admin/shows/${showId}`);
    // Recordings is a group inside "The show", above the setlist (HSA-503).
    await openGroup(page, "The show");
    await openGroup(page, "Recordings");
    const recordings = page.getByRole("list", { name: "Recordings" });
    const details = recordings.getByRole("button", { name: /^Details of the / });
    await waitForHydration(details);
    await details.click();
    await recordings.getByRole("button", { name: "Find taper" }).click();
    await recordings.getByRole("combobox", { name: "Search taper by name" }).fill(name);
    await recordings.getByRole("option", { name: `+ New person: ${name}` }).click();
    await expect(recordings.getByText(`${name} (new person)`)).toBeVisible();

    // The new person and the recording's change are two changes of one save. A save that makes a
    // record opens the review first.
    const bar = page.getByRole("region", { name: "Unsaved changes" });
    await expect(bar).toContainText("2 unsaved changes");
    await bar.getByRole("button", { name: "Review and save" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Save 2 changes" }).click();
    await expect(bar).toContainText("No unsaved changes");

    await page.reload();
    await openGroup(page, "The show");
    await openGroup(page, "Recordings");
    const again = page.getByRole("list", { name: "Recordings" });
    await waitForHydration(again.getByRole("button", { name: /^Details of the / }));
    await expect(again).toContainText(name);
    const people = await query<{ id: number }>(`SELECT id FROM people WHERE name = $1`, [name]);
    expect(people).toHaveLength(1);
    const taper = await query<{ taperId: number | null }>(`SELECT "taperId" FROM recordings WHERE id = $1`, [recordingId]);
    expect(taper[0].taperId).toBe(people[0].id);
  });
});
