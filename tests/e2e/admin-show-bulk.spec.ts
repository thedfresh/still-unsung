import { randomBytes } from "node:crypto";
import type { Page } from "@playwright/test";
import { expect, test } from "../support/e2e";
import { expectCleanPage } from "../support/clean-page";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { addSetlist, addShow, entity, listValue, row, songWorkKind } from "../support/show-builder";

// HSA-359: the bar of the ticked rows joins them into a run, splits a run, moves them together,
// sets the lineup of every ticked row and cites them all. Each action is one step of the draft
// with one Undo, and the save writes it in one changeset. Invented data only. The editor is for
// desktop and tablet landscape; these tests run at desktop width.

async function seedShow(opts: { secondSet?: boolean } = {}) {
  const tag = randomBytes(4).toString("hex");
  const kind = await songWorkKind();
  const titles = [`Kestrel ${tag}`, `Ember ${tag}`, `Tideline ${tag}`, `Bramble ${tag}`, ...(opts.secondSet ? [`Quill ${tag}`, `Fern ${tag}`] : [])];
  const works: number[] = [];
  for (const title of titles) {
    const id = await entity("WORK");
    await row("works", ["id", "title", "workKindId"], [id, title, kind]);
    works.push(id);
  }
  const person = async (name: string) => {
    const id = await entity("PERSON");
    await row("people", ["id", "name", "key"], [id, name, `bulk-${name.replace(" ", "-").toLowerCase()}`]);
    return id;
  };
  const member = await person(`Mia ${tag}`);
  const guest = await person(`Gus ${tag}`);
  const bandId = await entity("BAND");
  await row("bands", ["id", "name"], [bandId, `Bulk Band ${tag}`]);
  const membership = await entity("LINEUP_ENTRY");
  await row("lineup_entries", ["id", "personId", "bandId", "dateYear"], [membership, member, bandId, 1975]);
  const showId = await addShow({ slug: `bulk-${tag}`, year: 1983, month: 6, day: 11 });
  await query(`UPDATE shows SET "bandId" = $1 WHERE id = $2`, [bandId, showId]);
  const setType = await listValue("set_types", "name", `Set ${tag}`, { displayName: "First set" });
  const { setId, segmentIds: firstIds } = await addSetlist(showId, setType, works.slice(0, 4).map((workId) => ({ workId })));
  let segmentIds = firstIds;
  let secondSetId: number | null = null;
  if (opts.secondSet) {
    const secondType = await listValue("set_types", "name", `Encore ${tag}`, { displayName: "Encore" });
    const second = await addSetlist(showId, secondType, works.slice(4).map((workId) => ({ workId })));
    await query(`UPDATE sets SET position = 2 WHERE id = $1`, [second.setId]);
    secondSetId = second.setId;
    segmentIds = [...firstIds, ...second.segmentIds];
  }
  const source = await entity("SOURCE");
  await row("sources", ["id", "key", "title"], [source, `tape-${tag}`, `Tape ${tag}`]);
  return { tag, showId, setId, secondSetId, segmentIds, member, guest, memberName: `Mia ${tag}`, guestName: `Gus ${tag}`, source, sourceTitle: `Tape ${tag}`, titles };
}

/** The segue button of the row with this title, whatever its number now. */
const segue = (page: Page, title: string) => page.getByRole("button", { name: new RegExp(`^Segue: segment \\d+ ${title} runs into the next segment$`) });

/** Save every change of the draft through the review. */
async function saveAll(page: Page) {
  await page.getByRole("region", { name: "Unsaved changes" }).getByRole("button", { name: "Review and save" }).click();
  await page.getByRole("button", { name: /^Save \d+ changes?$/ }).click();
}

/** How many changesets wrote these rows of one table. */
async function changesetsOf(table: string, ids: number[]): Promise<number> {
  const rows = await query<{ n: number }>(`SELECT count(DISTINCT "changesetId")::int AS n FROM changeset_items WHERE "tableName" = $1 AND "recordId" = ANY($2::int[])`, [table, ids]);
  return rows[0].n;
}

test.describe("the ticked rows' bar: runs, lineup and citations for all (HSA-359)", () => {
  test.beforeEach(async ({ context, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "These tests run at desktop width; the tablet layout has its own tests.");
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("moves ticked rows together, joins them into a run, splits it, undoes each step whole, and saves the run in one changeset", async ({ page }) => {
    const seeded = await seedShow();
    const [kestrel, ember, tideline, bramble] = seeded.titles;
    await page.goto(`/admin/shows/${seeded.showId}`);
    await page.getByRole("checkbox", { name: `Tick segment 1 ${kestrel}` }).check();
    await page.getByRole("checkbox", { name: `Tick segment 3 ${tideline}` }).check();
    await page.getByRole("checkbox", { name: `Tick segment 4 ${bramble}` }).check();
    const bar = page.getByRole("region", { name: "Ticked rows" });
    await expect(bar).toContainText("3 rows ticked");

    // Not next to each other: Join is off, and "Move ticked together" comes first.
    await expect(bar.getByRole("button", { name: "Join into a run" })).toBeDisabled();
    await expectCleanPage(page);
    await bar.getByRole("button", { name: "Move ticked together" }).click();
    await expect(page.getByRole("article", { name: `segment 2 ${tideline}` })).toBeVisible();
    await expect(page.getByRole("article", { name: `segment 3 ${bramble}` })).toBeVisible();
    await expect(page.getByRole("article", { name: `segment 4 ${ember}` })).toBeVisible();
    await expect(bar.getByRole("button", { name: "Move ticked together" })).toHaveCount(0);

    // Join: each ticked row but the last runs into the next.
    await bar.getByRole("button", { name: "Join into a run" }).click();
    await expect(segue(page, kestrel)).toHaveAttribute("aria-pressed", "true");
    await expect(segue(page, tideline)).toHaveAttribute("aria-pressed", "true");
    await expect(segue(page, bramble)).toHaveAttribute("aria-pressed", "false");
    const undo = page.getByRole("status").filter({ hasText: "Joined 3 rows into a run." });
    // Undo takes the whole join back: no segue is left.
    await undo.getByRole("button", { name: "Undo" }).click();
    await expect(segue(page, kestrel)).toHaveAttribute("aria-pressed", "false");
    await expect(segue(page, tideline)).toHaveAttribute("aria-pressed", "false");

    // Join again, then split: every ticked row stops; Undo brings the whole run back.
    await bar.getByRole("button", { name: "Join into a run" }).click();
    await bar.getByRole("button", { name: "Split run" }).click();
    await expect(segue(page, kestrel)).toHaveAttribute("aria-pressed", "false");
    await expect(segue(page, tideline)).toHaveAttribute("aria-pressed", "false");
    await page.getByRole("status").filter({ hasText: "Split the run of 3 rows." }).getByRole("button", { name: "Undo" }).click();
    await expect(segue(page, kestrel)).toHaveAttribute("aria-pressed", "true");
    await expect(segue(page, tideline)).toHaveAttribute("aria-pressed", "true");

    // The review shows the net changes; the save writes the moves and the run in one changeset.
    await saveAll(page);
    const [k, e, t, b] = seeded.segmentIds;
    await expect
      .poll(async () => (await query<{ id: number; joinsNext: string }>(`SELECT id, "joinsNext"::text AS "joinsNext" FROM segments WHERE id = ANY($1::int[]) ORDER BY "sortKey"`, [seeded.segmentIds])).map((r) => [r.id, r.joinsNext]))
      .toEqual([
        [k, "RUNS_INTO"],
        [t, "RUNS_INTO"],
        [b, "STOPS"],
        [e, "STOPS"],
      ]);
    expect(await changesetsOf("segments", seeded.segmentIds)).toBe(1);
  });

  test("a bulk panel does not reopen after Clear, and the next tick keeps its focus", async ({ page }) => {
    const seeded = await seedShow();
    const [kestrel, ember] = seeded.titles;
    await page.goto(`/admin/shows/${seeded.showId}`);
    await page.getByRole("checkbox", { name: `Tick segment 1 ${kestrel}` }).check();
    const bar = page.getByRole("region", { name: "Ticked rows" });
    await bar.getByRole("button", { name: "Lineup…" }).click();
    await expect(page.getByRole("region", { name: "Lineup of the 1 row ticked" })).toBeVisible();
    await bar.getByRole("button", { name: "Clear" }).click();
    await expect(bar).toHaveCount(0);

    const tick = page.getByRole("checkbox", { name: `Tick segment 2 ${ember}` });
    await tick.check();
    await expect(bar).toBeVisible();
    await expect(bar.getByRole("region", { name: /^Lineup of/ })).toHaveCount(0);
    await expect(bar.getByRole("button", { name: "Lineup…" })).toHaveAttribute("aria-expanded", "false");
    await expect(tick).toBeFocused();
  });

  test("marks a member absent, adds a guest and cites three ticked rows in one step each, and saves them in one changeset", async ({ page }) => {
    const seeded = await seedShow();
    const [, ember, tideline, bramble] = seeded.titles;
    await page.goto(`/admin/shows/${seeded.showId}`);
    for (const [n, title] of [[2, ember], [3, tideline], [4, bramble]] as const) await page.getByRole("checkbox", { name: `Tick segment ${n} ${title}` }).check();
    const bar = page.getByRole("region", { name: "Ticked rows" });

    // Lineup…: the member the rows inherit, marked not on all three; then a guest on all three.
    await bar.getByRole("button", { name: "Lineup…" }).click();
    const lineup = page.getByRole("region", { name: "Lineup of the 3 rows ticked" });
    await lineup.getByRole("button", { name: `Not on the ticked rows: ${seeded.memberName}` }).click();
    await expect(lineup.getByRole("button", { name: `Back on the ticked rows: ${seeded.memberName}` })).toBeVisible();
    await lineup.getByRole("button", { name: "Find person to add to the ticked rows" }).click();
    await lineup.getByRole("textbox", { name: "Search person to add to the ticked rows by name" }).fill(seeded.guestName);
    await lineup.getByRole("button", { name: "Search", exact: true }).click();
    await lineup.getByRole("button", { name: `Use ${seeded.guestName}` }).click();
    await expect(page.getByRole("status").filter({ hasText: `Added ${seeded.guestName} to 3 rows.` })).toBeVisible();
    await expectCleanPage(page);
    await lineup.getByRole("button", { name: /^Close: lineup of/ }).click();

    // Cite ticked…: one citation of the whole row on each ticked row.
    await bar.getByRole("button", { name: "Cite ticked…" }).click();
    const cite = page.getByRole("region", { name: "Cite the 3 ticked rows" });
    await cite.getByRole("button", { name: "Find source" }).click();
    await cite.getByRole("textbox", { name: "Search source by name" }).fill(seeded.sourceTitle);
    await cite.getByRole("button", { name: "Search", exact: true }).click();
    await cite.getByRole("button", { name: `Use ${seeded.sourceTitle}` }).click();
    await cite.getByRole("button", { name: "Add to the 3 ticked rows" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Cited 3 rows." })).toBeVisible();

    await saveAll(page);
    const rows = seeded.segmentIds.slice(1);
    await expect.poll(async () => (await query(`SELECT 1 FROM citations WHERE "sourceId" = $1 AND "entityId" = ANY($2::int[]) AND aspect IS NULL`, [seeded.source, rows])).length).toBe(3);
    const entries = await query<{ id: number; personId: number; absent: boolean }>(`SELECT id, "personId", absent FROM lineup_entries WHERE "segmentId" = ANY($1::int[])`, [rows]);
    expect(entries.filter((r) => r.personId === seeded.member && r.absent)).toHaveLength(3);
    expect(entries.filter((r) => r.personId === seeded.guest && !r.absent)).toHaveLength(3);
    const citations = (await query<{ id: number }>(`SELECT id FROM citations WHERE "sourceId" = $1`, [seeded.source])).map((r) => r.id);
    const lineupSets = await changesetsOf("lineup_entries", entries.map((r) => r.id));
    const citeSets = await changesetsOf("citations", citations);
    expect([lineupSets, citeSets]).toEqual([1, 1]);
    const both = await query<{ n: number }>(
      `SELECT count(DISTINCT "changesetId")::int AS n FROM changeset_items WHERE ("tableName" = 'lineup_entries' AND "recordId" = ANY($1::int[])) OR ("tableName" = 'citations' AND "recordId" = ANY($2::int[]))`,
      [entries.map((r) => r.id), citations],
    );
    expect(both[0].n).toBe(1);
  });

  test("moves ticked rows from two sets together under the first ticked row, and saves the move", async ({ page }) => {
    const seeded = await seedShow({ secondSet: true });
    const [kestrel, ember, tideline, bramble, quill, fern] = seeded.titles;
    await page.goto(`/admin/shows/${seeded.showId}`);
    // Row 1 is in the first set; Fern is in the second set.
    await page.getByRole("checkbox", { name: new RegExp(`^Tick segment \\d+ ${kestrel}$`) }).check();
    await page.getByRole("checkbox", { name: new RegExp(`^Tick segment \\d+ ${fern}$`) }).check();
    const bar = page.getByRole("region", { name: "Ticked rows" });
    await expect(bar.getByRole("button", { name: "Join into a run" })).toBeDisabled();
    await bar.getByRole("button", { name: "Move ticked together" }).click();
    await expect(bar.getByRole("button", { name: "Move ticked together" })).toHaveCount(0);
    await expect(bar.getByRole("button", { name: "Join into a run" })).toBeEnabled();
    // The reading order: Fern now sits right under Kestrel, in the first set; Quill stays in the second.
    const order = async () => (await page.getByRole("article").evaluateAll((els) => els.map((el) => el.getAttribute("aria-label") ?? ""))).map((l) => l.replace(/^segment \d+ /, "")).filter((l) => l.endsWith(seeded.tag));
    await expect.poll(order).toEqual([kestrel, fern, ember, tideline, bramble, quill]);

    // One row moves, so there is one change: the bar saves it without a review.
    await page.getByRole("region", { name: "Unsaved changes" }).getByRole("button", { name: "Save 1 change" }).click();
    const [k, e, t, b, q, f] = seeded.segmentIds;
    await expect
      .poll(async () => (await query<{ id: number; setId: number }>(`SELECT id, "setId" FROM segments WHERE id = ANY($1::int[]) ORDER BY "setId" = $2 DESC, "sortKey"`, [seeded.segmentIds, seeded.setId])).map((r) => [r.id, r.setId]))
      .toEqual([[k, seeded.setId], [f, seeded.setId], [e, seeded.setId], [t, seeded.setId], [b, seeded.setId], [q, seeded.secondSetId]]);
  });

  test("adds a guest to ticked rows when some of them already list that person, and adds no second entry", async ({ page }) => {
    const seeded = await seedShow();
    const [, ember, tideline, bramble] = seeded.titles;
    const [, , tidelineId] = seeded.segmentIds;
    const existing = await entity("LINEUP_ENTRY");
    await row("lineup_entries", ["id", "personId", "segmentId"], [existing, seeded.guest, tidelineId]);
    await page.goto(`/admin/shows/${seeded.showId}`);
    for (const title of [ember, tideline, bramble]) await page.getByRole("checkbox", { name: new RegExp(`^Tick segment \\d+ ${title}$`) }).check();
    await page.getByRole("region", { name: "Ticked rows" }).getByRole("button", { name: "Lineup…" }).click();
    const lineup = page.getByRole("region", { name: "Lineup of the 3 rows ticked" });
    await lineup.getByRole("button", { name: "Find person to add to the ticked rows" }).click();
    await lineup.getByRole("textbox", { name: "Search person to add to the ticked rows by name" }).fill(seeded.guestName);
    await lineup.getByRole("button", { name: "Search", exact: true }).click();
    await lineup.getByRole("button", { name: `Use ${seeded.guestName}` }).click();
    // HSA-235: the add counts the row it leaves.
    await expect(page.getByRole("status").filter({ hasText: `Added ${seeded.guestName} to 2 rows; already on 1 of 3 rows.` })).toBeVisible();

    await saveAll(page);
    const rows = seeded.segmentIds.slice(1, 4);
    await expect.poll(async () => (await query(`SELECT 1 FROM lineup_entries WHERE "personId" = $1 AND "segmentId" = ANY($2::int[])`, [seeded.guest, rows])).length).toBe(3);
    // The row that already listed the guest keeps its own entry, and no row has two.
    const entries = await query<{ id: number; segmentId: number }>(`SELECT id, "segmentId" FROM lineup_entries WHERE "personId" = $1 AND "segmentId" = ANY($2::int[])`, [seeded.guest, rows]);
    expect(new Set(entries.map((r) => r.segmentId)).size).toBe(3);
    expect(entries.find((r) => r.segmentId === tidelineId)?.id).toBe(existing);
  });

  test("removes a guest from the ticked rows in one step, with one Undo, and the save deletes the stored entries (HSA-235)", async ({ page }) => {
    const seeded = await seedShow();
    const [, ember, tideline, bramble] = seeded.titles;
    const [, emberId, tidelineId] = seeded.segmentIds;
    const stored: number[] = [];
    for (const segmentId of [emberId, tidelineId]) {
      const id = await entity("LINEUP_ENTRY");
      await row("lineup_entries", ["id", "personId", "segmentId"], [id, seeded.guest, segmentId]);
      stored.push(id);
    }
    await page.goto(`/admin/shows/${seeded.showId}`);
    for (const title of [ember, tideline, bramble]) await page.getByRole("checkbox", { name: new RegExp(`^Tick segment \\d+ ${title}$`) }).check();
    await page.getByRole("region", { name: "Ticked rows" }).getByRole("button", { name: "Lineup…" }).click();
    const lineup = page.getByRole("region", { name: "Lineup of the 3 rows ticked" });
    await expect(lineup).toContainText("on 2 of the 3 rows");
    await expectCleanPage(page);
    const remove = lineup.getByRole("button", { name: `Remove from the ticked rows: ${seeded.guestName}` });
    await remove.click();
    const undo = page.getByRole("status").filter({ hasText: `Removed ${seeded.guestName} from 2 rows.` });
    await expect(remove).toHaveCount(0);
    // Undo brings the guest back on both rows; remove again and save.
    await undo.getByRole("button", { name: "Undo" }).click();
    await expect(remove).toBeVisible();
    await remove.click();

    await saveAll(page);
    await expect.poll(async () => (await query(`SELECT 1 FROM lineup_entries WHERE id = ANY($1::int[])`, [stored])).length).toBe(0);
  });

  test("with every row of a set ticked, adds a person to the set as one set-level entry (HSA-235)", async ({ page }) => {
    const seeded = await seedShow();
    await page.goto(`/admin/shows/${seeded.showId}`);
    for (const [n, title] of seeded.titles.entries()) await page.getByRole("checkbox", { name: `Tick segment ${n + 1} ${title}` }).check();
    await page.getByRole("region", { name: "Ticked rows" }).getByRole("button", { name: "Lineup…" }).click();
    const lineup = page.getByRole("region", { name: "Lineup of the 4 rows ticked" });
    await expect(lineup).toContainText("These are all the rows of set 1.");
    await lineup.getByRole("button", { name: "Find person to add to the ticked rows" }).click();
    await lineup.getByRole("textbox", { name: "Search person to add to the ticked rows by name" }).fill(seeded.guestName);
    await lineup.getByRole("button", { name: "Search", exact: true }).click();
    await lineup.getByRole("button", { name: `Use ${seeded.guestName}` }).click();
    const where = lineup.getByRole("group", { name: `Where to add ${seeded.guestName}` });
    await expect(where.getByRole("button", { name: "Each of the 4 rows (one entry per row)" })).toBeVisible();
    await expectCleanPage(page);
    await where.getByRole("button", { name: "The whole set 1 (one entry)" }).click();
    await expect(page.getByRole("status").filter({ hasText: `Added ${seeded.guestName} to set 1.` })).toBeVisible();

    // One new entry: the bar saves it without a review.
    await page.getByRole("region", { name: "Unsaved changes" }).getByRole("button", { name: "Save 1 change" }).click();
    await expect.poll(async () => (await query(`SELECT 1 FROM lineup_entries WHERE "personId" = $1 AND "setId" = $2`, [seeded.guest, seeded.setId])).length).toBe(1);
    expect(await query(`SELECT 1 FROM lineup_entries WHERE "personId" = $1 AND "segmentId" = ANY($2::int[])`, [seeded.guest, seeded.segmentIds])).toHaveLength(0);
  });
});
