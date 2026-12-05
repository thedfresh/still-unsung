import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { expectCleanPage } from "../support/clean-page";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { addNote, addSetlist, addShow, entity, listValue, row, songWorkKind } from "../support/show-builder";

// HSA-337: the record panel of the show editor, on the show, on each set and on the opened row:
// notes with a preview, public or private; mentions; outside links; recent changes with Undo.
// Invented data only. The editor is for desktop and tablet landscape; these tests run at desktop
// width.

async function seedPanel() {
  const tag = randomBytes(4).toString("hex");
  const work = await entity("WORK");
  await row("works", ["id", "title", "workKindId"], [work, `Lantern ${tag}`, await songWorkKind()]);
  const person = await entity("PERSON");
  await row("people", ["id", "name", "key"], [person, `Quinn Quoted ${tag}`, `quinn-quoted-${tag}`]);
  const band = await entity("BAND");
  await row("bands", ["id", "name"], [band, `Shared Band ${tag}`]);
  const showId = await addShow({ slug: `panel-${tag}`, year: 1982, month: 4, day: 9 });
  const setType = await listValue("set_types", "name", `Set ${tag}`, { displayName: "First set" });
  const { segmentIds } = await addSetlist(showId, setType, [{ workId: work }]);
  // A note the show shares with a band, and an outside link of the show.
  await addNote(`Shared remark ${tag}`, false, showId);
  await query(`INSERT INTO note_attachments ("noteId", "entityId") SELECT "noteId", $2 FROM note_attachments WHERE "entityId" = $1`, [showId, band]);
  const system = await listValue("link_systems", "name", `Panel Wiki ${tag}`, { purpose: "IDENTIFY" });
  await query(`INSERT INTO external_ids ("entityId", "linkSystemId", value, "updatedAt") VALUES ($1, $2, $3, now())`, [showId, system, `wiki-${tag}`]);
  const quotes = await listValue("reference_kinds", "name", `quotes ${tag}`);
  return { tag, showId, segmentId: segmentIds[0], person, quotes, row: `segment 1 Lantern ${tag}`, band: `Shared Band ${tag}`, personName: `Quinn Quoted ${tag}` };
}

test.describe("the record panel of the show editor (HSA-337)", () => {
  test.beforeEach(async ({ context, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "These tests run at desktop width; the tablet layout has its own tests.");
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("adds notes to the show, a set and a row and a mention to the row, in one save", async ({ page }) => {
    const seeded = await seedPanel();
    await page.goto(`/admin/shows/${seeded.showId}`);
    const show = page.getByRole("region", { name: "Notes, mentions and changes of the show" });

    // The shared note names its other place; the outside link is listed.
    await expect(show.getByText(`This note is also attached to band "${seeded.band}".`, { exact: false })).toBeVisible();
    await expect(show.getByText(`Panel Wiki ${seeded.tag}: wiki-${seeded.tag}`)).toBeVisible();

    // A new public note on the show, in Markdown, with its preview.
    await show.getByRole("button", { name: "Add a note to the show" }).click();
    await show.getByRole("textbox", { name: "Text of note 2 on the show" }).fill("A **bold** remark.");
    await show.getByRole("combobox", { name: "Who sees note 2 on the show" }).selectOption("public");
    await show.getByRole("button", { name: "Preview note 2 on the show" }).click();
    await expect(show.getByRole("region", { name: "Preview of note 2 on the show" }).locator("strong")).toHaveText("bold");
    await show.getByRole("button", { name: "Write note 2 on the show" }).click();

    // A private note on set 1.
    await page.getByText("Notes, mentions and changes (set 1)").click();
    await page.getByRole("button", { name: "Add a note to set 1" }).click();
    await page.getByRole("textbox", { name: "Text of note 1 on set 1" }).fill("Set remark.");

    // A "quotes" mention on the opened row, with the person it quotes and how sure.
    await page.getByRole("button", { name: `Details of ${seeded.row}` }).click();
    const panel = page.getByRole("region", { name: `Notes, mentions and changes of ${seeded.row}` });
    await panel.getByRole("button", { name: `Add a mention to ${seeded.row}` }).click();
    const mention = `mention 1 on ${seeded.row}`;
    await panel.getByRole("combobox", { name: `Kind of ${mention}` }).selectOption({ label: `quotes ${seeded.tag}` });
    await panel.getByRole("button", { name: `Find record of ${mention}` }).click();
    await panel.getByRole("textbox", { name: `Search record of ${mention} by name` }).fill(seeded.personName);
    await panel.getByRole("button", { name: "Search", exact: true }).click();
    await panel.getByRole("button", { name: `Use ${seeded.personName}` }).click();
    await panel.getByRole("combobox", { name: `How sure is ${mention}` }).selectOption("PROBABLE");
    await expectCleanPage(page);

    const bar = page.getByRole("region", { name: "Unsaved changes" });
    await expect(bar.getByText("3 unsaved changes")).toBeVisible();
    await bar.getByRole("button", { name: "Review and save" }).click();
    await page.getByRole("button", { name: "Save 3 changes" }).click();
    await expect
      .poll(async () => (await query<{ n: number }>(`SELECT count(*)::int AS n FROM "references" WHERE "fromId" = $1`, [seeded.segmentId]))[0].n)
      .toBe(1);
    const [stored] = await query(`SELECT "toId", "referenceKindId", certainty::text AS certainty FROM "references" WHERE "fromId" = $1`, [seeded.segmentId]);
    expect(stored).toEqual({ toId: seeded.person, referenceKindId: seeded.quotes, certainty: "PROBABLE" });
    const notes = await query<{ body: string; isPublic: boolean }>(
      `SELECT n.body, n."isPublic" FROM notes n JOIN note_attachments a ON a."noteId" = n.id WHERE a."entityId" IN ($1, (SELECT "setId" FROM segments WHERE id = $2)) ORDER BY n.id`,
      [seeded.showId, seeded.segmentId],
    );
    expect(notes.map((n) => [n.body, n.isPublic])).toEqual([
      [`Shared remark ${seeded.tag}`, false],
      ["A **bold** remark.", true],
      ["Set remark.", false],
    ]);
  });

  test("lists the row's recent changes; Undo refuses in plain words when a later change touched the row", async ({ page }) => {
    const seeded = await seedPanel();
    await page.goto(`/admin/shows/${seeded.showId}`);
    const bar = page.getByRole("region", { name: "Unsaved changes" });
    const extent = async (value: string) => {
      await page.getByRole("button", { name: `Details of ${seeded.row}` }).click();
      await page.getByRole("region", { name: `How ${seeded.row} was played` }).getByRole("radiogroup", { name: "Extent" }).locator(`input[value="${value}"]`).check();
      await bar.getByRole("button", { name: "Save 1 change" }).click();
      await expect(bar.getByText("No unsaved changes")).toBeVisible();
    };
    await extent("FRAGMENT");
    await expect.poll(async () => (await query<{ extent: string }>(`SELECT extent::text AS extent FROM segments WHERE id = $1`, [seeded.segmentId]))[0].extent).toBe("FRAGMENT");
    await page.reload();
    await extent("PARTIAL");
    await expect.poll(async () => (await query<{ extent: string }>(`SELECT extent::text AS extent FROM segments WHERE id = $1`, [seeded.segmentId]))[0].extent).toBe("PARTIAL");
    const [first, second] = (
      await query<{ id: number }>(`SELECT DISTINCT "changesetId" AS id FROM changeset_items WHERE "tableName" = 'segments' AND "recordId" = $1 ORDER BY 1`, [seeded.segmentId])
    ).map((r) => r.id);

    await page.reload();
    await page.getByRole("button", { name: `Details of ${seeded.row}` }).click();
    const panel = page.getByRole("region", { name: `Notes, mentions and changes of ${seeded.row}` });
    await panel.getByRole("button", { name: `Undo change ${first}` }).click();
    await expect(panel.getByText(`Change ${first} cannot be undone now:`)).toBeVisible();
    await expectCleanPage(page);

    // While the draft has unsaved changes, Undo waits: a stale draft could write the undone value back.
    await panel.getByRole("button", { name: `Add a note to ${seeded.row}` }).click();
    await expect(panel.getByRole("button", { name: `Undo change ${second}` })).toBeDisabled();
    await expect(panel.getByText("Save or discard your changes first.").first()).toBeVisible();
    await panel.getByRole("button", { name: `Remove note 1 on ${seeded.row}` }).click();
    await expect(panel.getByRole("button", { name: `Undo change ${second}` })).toBeEnabled();

    // The newest change can be undone: the confirm page of the one undo function opens.
    await panel.getByRole("button", { name: `Undo change ${second}` }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/changes/${second}/undo$`));
    await expect(page.getByRole("button", { name: "Confirm undo" })).toBeVisible();
  });
});
