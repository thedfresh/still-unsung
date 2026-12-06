import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { expectCleanPage } from "../support/clean-page";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { addSetlist, addShow, entity, listValue, row, songWorkKind } from "../support/show-builder";

// HSA-352: the entry ⋯ menu of the show editor. A bill row, a lineup entry and a singer entry each
// open the shared record panel in place: notes, mentions, citations and the entry's changes.
// Invented data only. The editor is for desktop and tablet landscape; these tests run at desktop
// width.

async function seedEntries() {
  const tag = randomBytes(4).toString("hex");
  const work = await entity("WORK");
  await row("works", ["id", "title", "workKindId"], [work, `Harbor ${tag}`, await songWorkKind()]);
  const people: number[] = [];
  for (const name of [`Opal ${tag}`, `Gus ${tag}`, `Sia ${tag}`, `Quin ${tag}`]) {
    const id = await entity("PERSON");
    await row("people", ["id", "name", "key"], [id, name, `entry-${name.replace(" ", "-").toLowerCase()}`]);
    people.push(id);
  }
  const showId = await addShow({ slug: `entry-${tag}`, year: 1984, month: 7, day: 3 });
  const setType = await listValue("set_types", "name", `Set ${tag}`, { displayName: "First set" });
  const { segmentIds } = await addSetlist(showId, setType, [{ workId: work }]);
  const billId = await entity("BILL_ENTRY");
  await row("bill_entries", ["id", "showId", "actPersonId", "role", "position"], [billId, showId, people[0], "OPENER", 1]);
  const lineupId = await entity("LINEUP_ENTRY");
  await row("lineup_entries", ["id", "showId", "personId"], [lineupId, showId, people[1]]);
  const vocalId = await entity("VOCAL_ENTRY");
  await row("vocal_entries", ["id", "segmentId", "personId", "role"], [vocalId, segmentIds[0], people[2], "HARMONY"]);
  const kind = await listValue("reference_kinds", "name", `names ${tag}`);
  return { tag, showId, billId, lineupId, vocalId, kind, quoted: people[3], row: `segment 1 Harbor ${tag}` };
}

test.describe("the entry menu of the show editor (HSA-352)", () => {
  test.beforeEach(async ({ context, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "These tests run at desktop width; the tablet layout has its own tests.");
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("adds a note to a bill row and a singer entry and a mention to a lineup entry, saves them, and shows them on reload", async ({ page }) => {
    const seeded = await seedEntries();
    const { tag } = seeded;
    const bill = `Opal ${tag} on the bill`;
    const guest = `Gus ${tag} at the show`;
    const singer = `Sia ${tag} (harmony) on ${seeded.row}`;
    /** Open the entry's panel from its ⋯ menu; the panel opens in place, not in a modal. */
    const open = async (name: string) => {
      await page.getByRole("button", { name: `More for ${name}` }).click();
      await page.getByRole("menuitem", { name: "Notes, mentions and changes" }).click();
      const panel = page.getByRole("region", { name: `Notes, mentions and changes of ${name}` });
      await expect(panel).toBeVisible();
      // The focus moves into the panel.
      await expect(panel).toBeFocused();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      return panel;
    };
    await page.goto(`/admin/shows/${seeded.showId}`);

    // The bill row: a note. Its cite mark stays on the line.
    await expect(page.getByRole("button", { name: `Cite the billing of ${bill}` })).toBeVisible();
    const billPanel = await open(bill);
    // Esc closes the panel and returns the focus to the ⋯ button; the Close button does the same.
    await page.keyboard.press("Escape");
    await expect(billPanel).toHaveCount(0);
    await expect(page.getByRole("button", { name: `More for ${bill}` })).toBeFocused();
    await open(bill);
    await billPanel.getByRole("button", { name: `Close the notes, mentions and changes of ${bill}` }).click();
    await expect(billPanel).toHaveCount(0);
    await expect(page.getByRole("button", { name: `More for ${bill}` })).toBeFocused();
    await open(bill);
    // "Changes to this entry" opens the History tab on the entry (HSA-357); the panel stays open.
    await billPanel.getByRole("button", { name: /^Changes to this entry/ }).click();
    await expect(page.getByText(`Only changes to ${bill}.`)).toBeVisible();
    await billPanel.getByRole("button", { name: `Add a note to ${bill}` }).click();
    await billPanel.getByRole("textbox", { name: `Text of note 1 on ${bill}` }).fill("Opened the night.");

    // The show's guest: a mention of a person.
    const guestPanel = await open(guest);
    await guestPanel.getByRole("button", { name: `Add a mention to ${guest}` }).click();
    const mention = `mention 1 on ${guest}`;
    await guestPanel.getByRole("combobox", { name: `Kind of ${mention}` }).selectOption({ label: `names ${tag}` });
    await guestPanel.getByRole("button", { name: `Find record of ${mention}` }).click();
    await guestPanel.getByRole("textbox", { name: `Search record of ${mention} by name` }).fill(`Quin ${tag}`);
    await guestPanel.getByRole("button", { name: "Search", exact: true }).click();
    await guestPanel.getByRole("button", { name: `Use Quin ${tag}` }).click();

    // The singer entry, in the opened row: its own cite mark of who sang, and a note.
    await page.getByRole("button", { name: `Details of ${seeded.row}` }).click();
    await expect(page.getByRole("button", { name: `Cite who sang of ${singer}` })).toBeVisible();
    const singerPanel = await open(singer);
    await singerPanel.getByRole("button", { name: `Add a note to ${singer}` }).click();
    await singerPanel.getByRole("textbox", { name: `Text of note 1 on ${singer}` }).fill("Sang the high part.");
    await expectCleanPage(page);

    const bar = page.getByRole("region", { name: "Unsaved changes" });
    await expect(bar.getByText("3 unsaved changes")).toBeVisible();
    await bar.getByRole("button", { name: "Review and save" }).click();
    await expect(page.getByText(`Note 1 on ${bill.replace(" on the bill", "")}`, { exact: false }).first()).toBeVisible();
    await page.getByRole("button", { name: "Save 3 changes" }).click();
    await expect
      .poll(async () => (await query<{ n: number }>(`SELECT count(*)::int AS n FROM note_attachments WHERE "entityId" IN ($1, $2)`, [seeded.billId, seeded.vocalId]))[0].n)
      .toBe(2);
    const [stored] = await query(`SELECT "toId", "referenceKindId" FROM "references" WHERE "fromId" = $1`, [seeded.lineupId]);
    expect(stored).toEqual({ toId: seeded.quoted, referenceKindId: seeded.kind });

    // On reload, each entry's panel shows what saved.
    await page.reload();
    await expect((await open(bill)).getByRole("textbox", { name: `Text of note 1 on ${bill}` })).toHaveValue("Opened the night.");
    await expect((await open(guest)).getByRole("button", { name: `Use Quin ${tag}` })).toHaveCount(0);
    await expect(page.getByRole("region", { name: `Notes, mentions and changes of ${guest}` }).getByText(`Quin ${tag}`).first()).toBeVisible();
  });
});
