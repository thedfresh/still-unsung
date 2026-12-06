import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { expectCleanPage } from "../support/clean-page";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { addNote, addSegment, addSet, addSetlist, addShow, entity, listValue, row, songWorkKind } from "../support/show-builder";

// HSA-356: a row delete never asks. The row goes from the draft at once and its line becomes a
// strip that says what went, with Undo. A set delete still asks, and offers to join the set with
// the set above instead. Invented data only. The editor is for desktop and tablet landscape; these
// tests run at desktop width.

async function seedShow() {
  const tag = randomBytes(4).toString("hex");
  const kind = await songWorkKind();
  const works: number[] = [];
  for (const title of [`Kestrel ${tag}`, `Ember ${tag}`, `Tideline ${tag}`, `Bramble ${tag}`]) {
    const id = await entity("WORK");
    await row("works", ["id", "title", "workKindId"], [id, title, kind]);
    works.push(id);
  }
  const people: number[] = [];
  for (const name of [`Rook ${tag}`, `Lark ${tag}`]) {
    const id = await entity("PERSON");
    await row("people", ["id", "name", "key"], [id, name, `row-delete-${name.replace(" ", "-").toLowerCase()}`]);
    people.push(id);
  }
  const showId = await addShow({ slug: `row-delete-${tag}`, year: 1983, month: 5, day: 9 });
  const first = await listValue("set_types", "name", `Set ${tag}`, { displayName: "First set" });
  const { setId, segmentIds } = await addSetlist(showId, first, [{ workId: works[0] }, { workId: works[1] }, { workId: works[2] }]);
  const second = await addSet(showId, first, 2);
  const lastSegment = await addSegment(second, "a", { workId: works[3] });
  // What hangs from row 2: a lineup entry, a singer, a note and three citations.
  const target = segmentIds[1];
  const lineupId = await entity("LINEUP_ENTRY");
  await row("lineup_entries", ["id", "segmentId", "personId"], [lineupId, target, people[0]]);
  const vocalId = await entity("VOCAL_ENTRY");
  await row("vocal_entries", ["id", "segmentId", "personId", "role"], [vocalId, target, people[1], "HARMONY"]);
  await addNote(`A remark ${tag}`, false, target);
  const source = await entity("SOURCE");
  await row("sources", ["id", "key", "title"], [source, `tape-${tag}`, `Tape ${tag}`]);
  for (const place of ["side A", "side B", "the box"]) {
    await query(`INSERT INTO citations ("entityId", aspect, "sourceId", place, "updatedAt") VALUES ($1, 'SEGMENT_IDENTIFICATION', $2, $3, now())`, [target, source, place]);
  }
  return { tag, showId, setId, segmentIds, lastSegment, lineupId, vocalId, source };
}

test.describe("deleting rows and sets in the show editor (HSA-356)", () => {
  test.beforeEach(async ({ context, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "These tests run at desktop width; the tablet layout has its own tests.");
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("deletes a row with what hangs from it in one click, undoes it exactly, and saves the delete in one changeset", async ({ page }) => {
    const seeded = await seedShow();
    const { tag } = seeded;
    const ember = `segment 2 Ember ${tag}`;
    const bar = page.getByRole("region", { name: "Unsaved changes" });
    await page.goto(`/admin/shows/${seeded.showId}`);
    await expect(page.getByRole("button", { name: `Delete ${ember}` })).toBeVisible();

    // One click: no question, and the line becomes a strip in the same place.
    await page.getByRole("button", { name: `Delete ${ember}` }).click();
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    const strip = page.getByRole("group", { name: `Deleted 2 · Ember ${tag}` });
    await expect(strip).toContainText(`Deleted: 2 · Ember ${tag}, with 1 vocal entry, 1 lineup entry, 3 citations, 1 note`);
    await expect(bar).toContainText("1 unsaved change");
    await expect(page.getByRole("article", { name: ember })).toHaveCount(0);
    // The rows after it close the gap; the strip sits between rows 1 and 2.
    await expect(page.getByRole("article", { name: `segment 2 Tideline ${tag}` })).toBeVisible();
    const order = await page.locator(`[id^="segment-"]`).evaluateAll((items) => items.map((item) => item.textContent ?? ""));
    expect(order.findIndex((text) => text.startsWith("Deleted:"))).toBe(1);
    // The focus goes to Undo.
    await expect(strip.getByRole("button", { name: `Undo the delete of 2 · Ember ${tag}` })).toBeFocused();
    await expectCleanPage(page);

    // Undo brings back the row with everything that hung from it: the draft has no change left.
    await strip.getByRole("button", { name: `Undo the delete of 2 · Ember ${tag}` }).click();
    await expect(page.getByRole("article", { name: ember })).toBeVisible();
    await expect(strip).toHaveCount(0);
    await expect(page.getByRole("article", { name: ember }).locator(":focus")).toHaveCount(1);
    await expect(bar).toContainText("No unsaved changes");

    // Ticked rows next to each other: one strip, with Undo all.
    await page.getByRole("checkbox", { name: `Tick segment 1 Kestrel ${tag}` }).check();
    await page.getByRole("checkbox", { name: `Tick ${ember}` }).check();
    await page.getByRole("region", { name: "Ticked rows" }).getByRole("button", { name: "Delete" }).click();
    const both = page.getByRole("group", { name: `Deleted 1 · Kestrel ${tag}, 2 · Ember ${tag}` });
    await expect(both).toContainText(`Deleted 2 rows: 1 · Kestrel ${tag}, 2 · Ember ${tag}, with 1 vocal entry, 1 lineup entry, 3 citations, 1 note`);
    await both.getByRole("button", { name: `Undo all the delete of 1 · Kestrel ${tag}, 2 · Ember ${tag}` }).click();
    await expect(page.getByRole("article", { name: `segment 1 Kestrel ${tag}` })).toBeVisible();
    await expect(page.getByRole("article", { name: ember })).toBeVisible();
    await expect(bar).toContainText("No unsaved changes");

    // Delete again and save: one changeset deletes the row and all that hung from it.
    await page.getByRole("button", { name: `Delete ${ember}` }).click();
    const target = seeded.segmentIds[1];
    const citationIds = (await query<{ id: number }>(`SELECT id FROM citations WHERE "sourceId" = $1`, [seeded.source])).map((r) => r.id);
    const attachmentIds = (await query<{ id: number }>(`SELECT id FROM note_attachments WHERE "entityId" = $1`, [target])).map((r) => r.id);
    expect(citationIds).toHaveLength(3);
    expect(attachmentIds).toHaveLength(1);
    await bar.getByRole("button", { name: "Save 1 change" }).click();
    await expect.poll(async () => (await query(`SELECT 1 FROM segments WHERE id = $1`, [target])).length).toBe(0);
    expect(await query(`SELECT 1 FROM lineup_entries WHERE id = $1`, [seeded.lineupId])).toHaveLength(0);
    expect(await query(`SELECT 1 FROM vocal_entries WHERE id = $1`, [seeded.vocalId])).toHaveLength(0);
    expect(await query(`SELECT 1 FROM citations WHERE "sourceId" = $1`, [seeded.source])).toHaveLength(0);
    expect(await query(`SELECT 1 FROM note_attachments WHERE "entityId" = $1`, [target])).toHaveLength(0);
    const changesets = await query<{ n: number }>(
      `SELECT count(DISTINCT "changesetId")::int AS n FROM changeset_items WHERE ("tableName" = 'segments' AND "recordId" = $1) OR ("tableName" = 'lineup_entries' AND "recordId" = $2) OR ("tableName" = 'vocal_entries' AND "recordId" = $3) OR ("tableName" = 'citations' AND "recordId" = ANY($4::int[])) OR ("tableName" = 'note_attachments' AND "recordId" = ANY($5::int[]))`,
      [target, seeded.lineupId, seeded.vocalId, citationIds, attachmentIds],
    );
    expect(changesets[0].n).toBe(1);
    // The citations and the note attachment are in that one changeset too.
    const parts = await query<{ n: number }>(
      `SELECT count(*)::int AS n FROM changeset_items WHERE ("tableName" = 'citations' AND "recordId" = ANY($1::int[])) OR ("tableName" = 'note_attachments' AND "recordId" = ANY($2::int[]))`,
      [citationIds, attachmentIds],
    );
    expect(parts[0].n).toBe(4);
    // After the save, the strip has gone.
    await expect(page.getByRole("group", { name: /^Deleted / })).toHaveCount(0);
  });

  test("a set delete still asks first, and offers to join the set with the set above instead", async ({ page }) => {
    const seeded = await seedShow();
    const { tag } = seeded;
    await page.goto(`/admin/shows/${seeded.showId}`);

    // The first set has no set above: no join.
    await page.getByRole("button", { name: "More for set 1" }).click();
    await page.getByRole("menuitem", { name: "Delete set…" }).click();
    const ask = page.getByRole("alertdialog", { name: "Confirm the delete" });
    await expect(ask).toContainText("Delete this set with its 3 rows?");
    await expect(ask.getByRole("button", { name: "Join with the set above instead" })).toHaveCount(0);
    await ask.getByRole("button", { name: "Keep" }).click();

    // The second set: the join keeps its row and moves it to the end of set 1.
    await page.getByRole("button", { name: "More for set 2" }).click();
    await page.getByRole("menuitem", { name: "Delete set…" }).click();
    await expect(ask).toContainText("Delete this set with its 1 row?");
    await expectCleanPage(page);
    await ask.getByRole("button", { name: "Join with the set above instead" }).click();
    await expect(ask).toHaveCount(0);
    await expect(page.getByRole("heading", { name: /^Set 2/ })).toHaveCount(0);
    await expect(page.getByRole("article", { name: `segment 4 Bramble ${tag}` })).toBeVisible();
  });
});
