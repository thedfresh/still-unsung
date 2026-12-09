import { randomBytes } from "node:crypto";
import { expect, test, type Page } from "../support/e2e";
import { expectCleanPage } from "../support/clean-page";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { addSetlist, addShow, entity, row, songWorkKind, freeDate, testSetType } from "../support/show-builder";
import { closeRail, openRail } from "../support/show-editor-rail";

// HSA-357: the History tab of the show editor's rail. Every saved change to the show and its
// records, newest first, 20 at a time, filtered by who made it and by record, with Undo in place.
// Invented data only. The editor is for desktop and tablet landscape. On the tablet the rail is a
// drawer over the setlist, so the test closes it to reach a row and opens it again to read the tab.

async function seedShow() {
  const tag = randomBytes(4).toString("hex");
  const work = await entity("WORK");
  await row("works", ["id", "title", "workKindId"], [work, `Lantern ${tag}`, await songWorkKind()]);
  const showId = await addShow({ slug: `history-${tag}`, ...(await freeDate()) });
  const setType = await testSetType(tag);
  const { segmentIds } = await addSetlist(showId, setType, [{ workId: work }]);
  return { tag, showId, segmentId: segmentIds[0], row: `segment 1 Lantern ${tag}` };
}

/** Store `count` applied changes to the show by `userId`, oldest first, as a save would. Returns their numbers. */
async function seedChanges(userId: string, showId: number, count: number, words: string): Promise<number[]> {
  const ids: number[] = [];
  for (let i = 1; i <= count; i++) {
    const [made] = await query<{ id: number }>(
      `INSERT INTO changesets ("userId", path, status, summary, "ownKnowledge", "appliedAt") VALUES ($1, 'MCP', 'APPLIED', $2, true, now() + make_interval(secs => $3)) RETURNING id`,
      [userId, `${words} ${i}.`, i],
    );
    await query(`INSERT INTO changeset_items ("changesetId", position, "tableName", "recordId", action) VALUES ($1, 1, 'shows', $2, 'UPDATE')`, [made.id, showId]);
    ids.push(made.id);
  }
  return ids;
}

const historyList = (page: Page) => page.getByRole("tabpanel").getByRole("list");

test.describe("the History tab of the show editor (HSA-357)", () => {
  let admin: { id: string; sessionToken: string };
  test.beforeEach(async ({ context, baseURL }) => {
    admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("a row's changes open the tab on the row; Undo refuses in plain words, waits for a saved draft, and undoes in place", async ({ page }) => {
    const seeded = await seedShow();
    await page.goto(`/admin/shows/${seeded.showId}`);
    const bar = page.getByRole("region", { name: "Unsaved changes" });
    const extentOf = async () => (await query<{ extent: string }>(`SELECT extent::text AS extent FROM segments WHERE id = $1`, [seeded.segmentId]))[0].extent;
    const extent = async (value: string) => {
      await page.getByRole("button", { name: `Details of ${seeded.row}` }).click();
      await page.getByRole("region", { name: `How ${seeded.row} was played` }).getByRole("radiogroup", { name: "Extent" }).locator(`input[value="${value}"]`).check();
      await bar.getByRole("button", { name: "Save 1 change" }).click();
      await expect(bar.getByText("No unsaved changes")).toBeVisible();
    };
    await extent("FRAGMENT");
    await expect.poll(extentOf).toBe("FRAGMENT");
    await page.reload();
    await extent("PARTIAL");
    await expect.poll(extentOf).toBe("PARTIAL");
    const [first, second] = (
      await query<{ id: number }>(`SELECT DISTINCT "changesetId" AS id FROM changeset_items WHERE "tableName" = 'segments' AND "recordId" = $1 ORDER BY 1`, [seeded.segmentId])
    ).map((r) => r.id);

    await page.reload();
    await page.getByRole("button", { name: `Details of ${seeded.row}` }).click();
    const panel = page.getByRole("region", { name: `Notes, mentions and changes of ${seeded.row}` });
    await panel.getByRole("button", { name: /^Changes to this row/ }).click();
    await expect(page.getByRole("tab", { name: "History" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByText(`Only changes to ${seeded.row}.`)).toBeVisible();
    await expect(page.getByText("Showing 2 of 2 changes, newest first.")).toBeVisible();
    const list = historyList(page);
    await expect(list.getByRole("listitem")).toHaveCount(2);
    await expect(list.getByRole("listitem").first()).toContainText(`Change ${second}`);
    await expect(list.getByRole("listitem").first()).toContainText("by you");

    // The older change: a later change touched the row, so the undo is refused in plain words.
    await list.getByRole("button", { name: `Undo change ${first}` }).click();
    await expect(list.getByText(`Change ${first} cannot be undone now:`)).toBeVisible();
    await expectCleanPage(page);

    // While the draft has unsaved changes, Undo waits: a stale draft could write the undone value back.
    await closeRail(page);
    await panel.getByRole("button", { name: `Add a note to ${seeded.row}` }).click();
    await openRail(page);
    await expect(page.getByText(`Only changes to ${seeded.row}.`)).toBeVisible();
    await expect(list.getByRole("button", { name: `Undo change ${second}` })).toBeDisabled();
    await expect(list.getByText("Save or discard your changes first.").first()).toBeVisible();
    await closeRail(page);
    await panel.getByRole("button", { name: `Remove note 1 on ${seeded.row}` }).click();
    await openRail(page);
    await expect(list.getByRole("button", { name: `Undo change ${second}` })).toBeEnabled();

    // The newest change undoes in place, after a confirm step. The undo is a change of its own, listed first.
    await list.getByRole("button", { name: `Undo change ${second}` }).click();
    await list.getByRole("button", { name: `Confirm undo of change ${second}` }).click();
    await expect(page.getByText(new RegExp(`Change ${second} is undone. The undo is change \\d+.`))).toBeVisible();
    await expect.poll(extentOf).toBe("FRAGMENT");
    await expect(page.getByText("Showing 3 of 3 changes, newest first.")).toBeVisible();
    await expect(list.getByText(`Undone by change`)).toBeVisible();
    const [undo] = (await query<{ id: number }>(`SELECT id FROM changesets WHERE "undoesId" = $1`, [second])).map((r) => r.id);
    await expect(list.getByRole("listitem").first()).toContainText(`Change ${undo}`);
    // The undo can itself be undone; the editor shows the stored row with no unsaved change.
    await expect(list.getByRole("button", { name: `Undo change ${undo}` })).toBeEnabled();
    await expect(bar.getByText("No unsaved changes")).toBeVisible();

    // "Show every change to the show" drops the record filter.
    await page.getByRole("button", { name: "Show every change to the show" }).click();
    await expect(page.getByText(`Only changes to ${seeded.row}.`)).toHaveCount(0);
    await expect(page.getByText("Showing 3 of 3 changes, newest first.")).toBeVisible();
  });

  test("filters by who made the change and shows 20 at a time, with Show more", async ({ page }) => {
    const seeded = await seedShow();
    const agent = await seedSignedInUser("AGENT");
    const agentChanges = await seedChanges(agent.id, seeded.showId, 24, "Agent change");
    const [mine] = await query<{ id: number }>(`INSERT INTO changesets ("userId", path, status, summary, "ownKnowledge", "appliedAt") VALUES ($1, 'ADMIN', 'APPLIED', 'My change.', true, now() + interval '1 hour') RETURNING id`, [admin.id]);
    // A change to the set: its stored state names the show, so it is the show's change but not the show's own.
    await query(
      `INSERT INTO changeset_items ("changesetId", position, "tableName", "recordId", action, after) SELECT $1, 1, 'sets', id, 'UPDATE', jsonb_build_object('showId', "showId") FROM sets WHERE id = (SELECT "setId" FROM segments WHERE id = $2)`,
      [mine.id, seeded.segmentId],
    );
    await page.goto(`/admin/shows/${seeded.showId}`);

    // The Show ⋯ menu's "Changes to this show" opens the tab on the show.
    await page.getByRole("button", { name: "More for the show" }).click();
    await page.getByRole("menuitem", { name: "Changes to this show" }).click();
    await expect(page.getByRole("tab", { name: "History" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByText("Showing 20 of 24 changes, newest first.")).toBeVisible();
    await page.getByRole("button", { name: "Show every change to the show" }).click();

    // The whole show: 25 changes, 20 at a time.
    await expect(page.getByText("Showing 20 of 25 changes, newest first.")).toBeVisible();
    const list = historyList(page);
    await expect(list.getByRole("listitem").first()).toContainText("My change.");
    await expect(list.getByRole("listitem").nth(1)).toContainText("by an agent");
    await page.getByRole("button", { name: "Show more" }).click();
    await expect(page.getByText("Showing 25 of 25 changes, newest first.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Show more" })).toHaveCount(0);
    await expect(list.getByRole("listitem").last()).toContainText(`Change ${agentChanges[0]}`);

    const madeBy = page.getByRole("combobox", { name: "Made by" });
    await madeBy.selectOption({ label: "You" });
    await expect(page.getByText("Showing 1 of 1 change, newest first.")).toBeVisible();
    await expect(list.getByRole("listitem")).toContainText("My change.");
    await madeBy.selectOption({ label: "An agent" });
    await expect(page.getByText("Showing 20 of 24 changes, newest first.")).toBeVisible();
    await madeBy.selectOption({ label: "The import" });
    await expect(page.getByText("No saved changes.")).toBeVisible();
    await expectCleanPage(page);
  });
});
