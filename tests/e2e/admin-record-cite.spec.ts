import { randomBytes } from "node:crypto";
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { expectCleanPage } from "../support/clean-page";
import { seedLyricWork } from "../support/lyric-work-seed";
import { openGroups, saveFrameDraft, seedBand, seedPlace, seedSource } from "../support/record-editor-e2e";

// HSA-454: the record editors cite with the show editor's cite form, and take notes and mentions with
// the show editor's record panel. No box asks for the number of a record. What the editors save is in
// `src/lib/records/record-edits.test.ts` and `tests/db/*-editors.test.ts`; the form's states are in
// `record-cite.test.tsx` and `panel-sections.test.tsx`. Invented data only.

async function seedPerson(name: string): Promise<number> {
  const [row] = await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ('PERSON') RETURNING id`);
  await query(`INSERT INTO people (id, name, key, "updatedAt") VALUES ($1, $2, $3, now())`, [row.id, name, `key-${randomBytes(4).toString("hex")}`]);
  return row.id;
}

/** The cite mark of a whole record opens the one cite form in a popover (HSA-501). */
async function openCite(page: Page, noun: string) {
  await page.getByRole("button", { name: `Cite the whole of the ${noun}`, exact: true }).click();
  const popover = page.getByRole("dialog", { name: `Cite the whole of the ${noun}` });
  await expect(popover).toBeVisible();
  return popover;
}

/** Close the popover, so it does not lie over the save bar. */
async function closeCite(popover: Locator) {
  await popover.getByRole("button", { name: /^Close: / }).click();
  await expect(popover).toBeHidden();
}

const addOf = (noun: string) => `Add the citation of the whole of the ${noun}`;
const listOf = (noun: string) => `Citations of the whole of the ${noun}`;

test.describe("the cite form on a record editor", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("cites a source found by name, and the page asks for no ID", async ({ page }) => {
    const tag = randomBytes(4).toString("hex");
    const personId = await seedPerson(`Cited Person ${tag}`);
    const title = `Found Notebook ${tag}`;
    const sourceId = await seedSource(title);
    await page.goto(`/admin/people/${personId}`);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(`Cited Person ${tag}`);
    await openGroups(page);
    await expect(page.getByRole("textbox", { name: /number|ID$/i })).toHaveCount(0);
    await expectCleanPage(page);
    // No open cite form on the page: the form opens only from a cite mark.
    await expect(page.getByRole("button", { name: "Find source" })).toHaveCount(0);

    const popover = await openCite(page, "person");
    await page.getByRole("button", { name: "Find source" }).click();
    await page.getByRole("combobox", { name: "Search source by name" }).fill(title);
    await page.getByRole("option", { name: title, exact: true }).click();
    await page.getByRole("textbox", { name: "Where in it: page, track or time (optional)" }).fill("p. 12");
    await page.getByRole("button", { name: addOf("person") }).click();
    await expect(page.getByRole("list", { name: listOf("person") })).toContainText(`source "${title}", at p. 12`);
    await closeCite(popover);
    await expect(page.getByRole("button", { name: "Cited 1: the whole of the person" })).toBeVisible();
    await saveFrameDraft(page);

    await expect
      .poll(async () => (await query<{ place: string }>(`SELECT place FROM citations WHERE "entityId" = $1 AND "sourceId" = $2`, [personId, sourceId])).map((row) => row.place))
      .toEqual(["p. 12"]);
  });

  test("cites a new source made from the form, saved with the citation", async ({ page }) => {
    const tag = randomBytes(4).toString("hex");
    const personId = await seedPerson(`Cited Person ${tag}`);
    const title = `Made Flyer ${tag}`;
    await page.goto(`/admin/people/${personId}`);
    await openGroups(page);

    const popover = await openCite(page, "person");
    await page.getByRole("button", { name: "Find source" }).click();
    await page.getByRole("combobox", { name: "Search source by name" }).fill(title);
    await page.getByRole("option", { name: `+ New source: ${title}` }).click();
    await expect(page.getByText(`${title} (new source)`)).toBeVisible();
    await page.getByRole("button", { name: addOf("person") }).click();
    await closeCite(popover);
    await saveFrameDraft(page);
    await page.getByRole("button", { name: /^Save 2 changes$/ }).click();

    await expect
      .poll(async () => (await query<{ title: string }>(`SELECT s.title FROM citations c JOIN sources s ON s.id = c."sourceId" WHERE c."entityId" = $1`, [personId])).map((row) => row.title))
      .toEqual([title]);
  });

  // The same two checks on the work, band, place and source editors: find a source by name, and make a new one.
  const editors: Array<{ name: string; path: string; seed: (tag: string) => Promise<number> }> = [
    { name: "work", path: "works", seed: async () => (await seedLyricWork()).workId },
    { name: "band", path: "bands", seed: (tag) => seedBand(`Cited Band ${tag}`) },
    { name: "place", path: "places", seed: (tag) => seedPlace(`Cited Hall ${tag}`) },
    { name: "source", path: "sources", seed: (tag) => seedSource(`Citing Source ${tag}`) },
  ];
  for (const editor of editors) {
    test(`the ${editor.name} editor finds a source by name and makes a new source, with no typed ID`, async ({ page }) => {
      const tag = randomBytes(4).toString("hex");
      const recordId = await editor.seed(tag);
      const found = `Found Notebook ${tag}`;
      const made = `Made Flyer ${tag}`;
      await seedSource(found);
      await page.goto(`/admin/${editor.path}/${recordId}`);
      await openGroups(page);
      await expect(page.getByRole("textbox", { name: /number|ID$/i })).toHaveCount(0);

      const popover = await openCite(page, editor.name);
      await page.getByRole("button", { name: "Find source" }).click();
      await page.getByRole("combobox", { name: "Search source by name" }).fill(found);
      await page.getByRole("option", { name: found, exact: true }).click();
      await expectCleanPage(page);
      await page.getByRole("button", { name: addOf(editor.name) }).click();
      await expect(page.getByRole("list", { name: listOf(editor.name) })).toContainText(`source "${found}"`);

      await page.getByRole("button", { name: "Find source" }).click();
      await page.getByRole("combobox", { name: "Search source by name" }).fill(made);
      await page.getByRole("option", { name: `+ New source: ${made}` }).click();
      await expect(page.getByText(`${made} (new source)`)).toBeVisible();
      await expectCleanPage(page);
      await page.getByRole("button", { name: addOf(editor.name) }).click();
      await closeCite(popover);
      await page.getByRole("button", { name: /^(Save 1 change|Review and save)$/ }).click();
      await page.getByRole("button", { name: /^Save \d+ changes$/ }).click();

      await expect
        .poll(async () => (await query<{ title: string }>(`SELECT s.title FROM citations c JOIN sources s ON s.id = c."sourceId" WHERE c."entityId" = $1 ORDER BY s.title`, [recordId])).map((row) => row.title))
        .toEqual([found, made]);
    });
  }

  test("a note has a preview, and a mention has 'said by' and a date", async ({ page }) => {
    const personId = await seedPerson(`Noted Person ${randomBytes(4).toString("hex")}`);
    // A mention needs a kind to start from: the browser test database has none.
    await query(`INSERT INTO reference_kinds (name, position) VALUES ('quotes', 1) ON CONFLICT (name) DO NOTHING`);
    await page.goto(`/admin/people/${personId}`);
    await openGroups(page);
    await page.getByRole("button", { name: "Add a note to this record" }).click();
    await page.getByRole("textbox", { name: /^Text of note 1 on this record/ }).fill("A **bold** claim.");
    await page.getByRole("button", { name: "Preview note 1 on this record" }).click();
    await expect(page.getByRole("region", { name: "Preview of note 1 on this record" }).locator("strong")).toHaveText("bold");
    await expect(page.getByRole("button", { name: "Attach a note from elsewhere to this record" })).toBeVisible();

    await page.getByRole("button", { name: "Add a mention to this record" }).click();
    await expect(page.getByText("Said by, mention 1 on this record:")).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Date of mention 1 on this record" })).toBeVisible();
    await expectCleanPage(page);
  });
});
