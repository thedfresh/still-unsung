import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { expectCleanPage } from "../support/clean-page";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { addNote, addShow, entity, listValue, row } from "../support/show-builder";

// HSA-358: the record panel's new fields. A mention's date, note, public mark, page text and cite
// mark; an entry's public mark and page text in its ⋯ panel; a note attached from elsewhere.
// Invented data only. The editor is for desktop and tablet landscape; these tests run at desktop
// width.

async function seed() {
  const tag = randomBytes(4).toString("hex");
  const people: number[] = [];
  for (const name of [`Wren ${tag}`, `Ike ${tag}`]) {
    const id = await entity("PERSON");
    await row("people", ["id", "name", "key"], [id, name, `fields-${name.replace(" ", "-").toLowerCase()}`]);
    people.push(id);
  }
  const showId = await addShow({ slug: `fields-${tag}`, year: 1985, month: 3, day: 2 });
  const otherShow = await addShow({ slug: `fields-other-${tag}`, year: 1985, month: 3, day: 9 });
  const lineupId = await entity("LINEUP_ENTRY");
  await row("lineup_entries", ["id", "showId", "personId"], [lineupId, showId, people[0]]);
  // A stored mention on the show, and a note on another show to attach from there.
  const kind = await listValue("reference_kinds", "name", `names ${tag}`);
  const referenceId = await entity("REFERENCE");
  await row("references", ["id", "fromId", "toId", "referenceKindId"], [referenceId, showId, people[1], kind]);
  await addNote(`Remark from the other night ${tag}`, false, otherShow);
  // A second note that shares the words "night <tag>", so the finder's list can narrow from two to one.
  await addNote(`Remark from the late night ${tag}`, false, otherShow);
  return { tag, showId, lineupId, referenceId };
}

test.describe("the record panel's mention fields, entry footer and attached notes (HSA-358)", () => {
  test.beforeEach(async ({ context, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "These tests run at desktop width; the tablet layout has its own tests.");
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("sets a mention's date and note, an entry's footer, and attaches a note from elsewhere, in one save", async ({ page }) => {
    const seeded = await seed();
    const { tag } = seeded;
    await page.goto(`/admin/shows/${seeded.showId}`);
    const show = page.getByRole("region", { name: "Notes, mentions and changes of the show" });
    const mention = "mention 1 on the show";

    // The mention: one date box with its preview, "as written", how sure of the date, a note, its footer and its cite mark.
    await show.getByRole("textbox", { name: `Date of ${mention}` }).fill("1985-03");
    await expect(show.getByText(/^On the page: /)).toBeVisible();
    await show.getByRole("textbox", { name: `Date as written, ${mention}` }).fill("early March");
    await show.getByRole("checkbox", { name: `Date not certain, ${mention}` }).check();
    await show.getByRole("combobox", { name: `How sure is the date of ${mention}` }).selectOption("POSSIBLE");
    await show.getByRole("textbox", { name: `Note of ${mention}` }).fill("Named in the second verse.");
    const footer = show.getByRole("group", { name: `Page text and visibility of ${mention}` });
    await footer.getByRole("checkbox", { name: `Public: readers can see ${mention}` }).uncheck();
    await footer.getByRole("button", { name: `Add page text to ${mention}` }).click();
    await footer.getByRole("textbox", { name: new RegExp(`^Page text of ${mention}`) }).fill("Why it names him.");
    await expect(show.getByRole("button", { name: `Cite the whole of ${mention}` })).toBeVisible();

    // A note from another show, found by its text.
    await show.getByRole("button", { name: "Attach a note from elsewhere to the show" }).click();
    const finder = show.getByRole("group", { name: "Attach a note from elsewhere to the show" });
    const box = finder.getByRole("combobox", { name: "Text in the note" });
    // Too short a text asks for nothing; the list narrows as you type (HSA-421).
    const list = finder.getByRole("listbox", { name: "Notes found" });
    await box.fill("re");
    await expect(list).toHaveCount(0);
    await box.fill(`night ${tag}`);
    await expect(list.getByRole("option")).toHaveCount(2);
    await box.fill(`other night ${tag}`);
    await expect(list.getByRole("option")).toHaveCount(1);
    // The option names the note by its opening words, never by a bare ID (HSA-364).
    await finder.getByRole("option", { name: new RegExp(`^Remark from the other night ${tag}`) }).click();
    await expect(show.getByText(`Remark from the other night ${tag}`).first()).toBeVisible();

    // The lineup entry's footer, in its ⋯ panel.
    const guest = `Wren ${tag} at the show`;
    await page.getByRole("button", { name: `More for ${guest}` }).click();
    await page.getByRole("menuitem", { name: "Notes, mentions and changes" }).click();
    const entry = page.getByRole("region", { name: `Notes, mentions and changes of ${guest}` }).getByRole("group", { name: `Page text and visibility of ${guest}` });
    await entry.getByRole("checkbox", { name: `Public: readers can see ${guest}` }).uncheck();
    await entry.getByRole("button", { name: `Add page text to ${guest}` }).click();
    await entry.getByRole("textbox", { name: new RegExp(`^Page text of ${guest}`) }).fill("Sat in on two songs.");
    await expectCleanPage(page);

    const bar = page.getByRole("region", { name: "Unsaved changes" });
    await expect(bar.getByText("3 unsaved changes")).toBeVisible();
    await bar.getByRole("button", { name: "Review and save" }).click();
    await page.getByRole("button", { name: "Save 3 changes" }).click();
    await expect.poll(async () => (await query<{ n: number }>(`SELECT count(*)::int AS n FROM note_attachments WHERE "entityId" = $1`, [seeded.showId]))[0].n).toBe(1);
    const [reference] = await query(`SELECT "dateYear", "dateMonth", "dateAsWritten", "dateCertainty"::text, note FROM "references" WHERE id = $1`, [seeded.referenceId]);
    expect(reference).toEqual({ dateYear: 1985, dateMonth: 3, dateAsWritten: "early March", dateCertainty: "POSSIBLE", note: "Named in the second verse." });
    const entities = await query(`SELECT id, "pageText", "isPublic" FROM entities WHERE id = ANY($1) ORDER BY id`, [[seeded.lineupId, seeded.referenceId]]);
    expect(entities).toEqual([
      { id: seeded.lineupId, pageText: "Sat in on two songs.", isPublic: false },
      { id: seeded.referenceId, pageText: "Why it names him.", isPublic: false },
    ]);

    // On reload, the attached note names the other show it is on too.
    await page.reload();
    await expect(page.getByRole("region", { name: "Notes, mentions and changes of the show" }).getByText("This note is also attached to", { exact: false })).toBeVisible();
    await expect(page.getByRole("textbox", { name: `Note of ${mention}` })).toHaveValue("Named in the second verse.");
  });
});
