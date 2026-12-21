import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { addShow } from "../support/show-builder";
import { openGroup } from "../support/record-editor-e2e";

// HSA-407: the citation form in the show editor, with the secondhand path (item 132): a source, the
// person who relayed it, and a note. One smoke test (HSA-472). What the form does in each state is in
// the database tests (`editor-mcp-sync.test.ts`, `admin-save.test.ts`, `new-person.test.ts`,
// `new-source.test.ts`, which also reads the Changes page's lines for a new source and a new person)
// and `src/lib/citations/cite.test.ts`. The "Relayed by" and "Listened by" fields are in
// `citation-fields.test.tsx`; the picker's options are in `record-picker.test.tsx`. Invented data only.

test("cites a date from a new source relayed by a new person, and shows both once saved", async ({ page, context, baseURL }) => {
  const admin = await seedSignedInUser("ADMIN");
  await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  const tag = randomBytes(4).toString("hex");
  const slug = `second-${tag}`;
  const showId = await addShow({ slug, year: 1984, month: 3, day: 9 });
  const hotline = `Hotline ${tag}`;
  const site = `Leading Site ${tag}`;
  const person = `Relay Person ${tag}`;
  const note = `Relayed by ${person}; not seen by the curator`;
  await page.goto(`/admin/shows/${showId}`);
  // The date is on the "When and where" card (HSA-533). Its cite form takes over the panel (HSA-539).
  await openGroup(page, "When and where");
  await page.getByRole("button", { name: "Cite the date of the show" }).click();
  const modal = page.getByRole("group", { name: "Cite the date of the show" });

  await modal.getByRole("button", { name: "Find source", exact: true }).click();
  await modal.getByRole("combobox", { name: "Search source by name" }).fill(hotline);
  await modal.getByRole("option", { name: `+ New source: ${hotline}` }).click();
  await expect(modal.getByText(`${hotline} (new source)`)).toBeVisible();

  // The source that led to it (item 201), new too: the same save makes it.
  await modal.getByRole("button", { name: "Find source that led to it" }).click();
  await modal.getByRole("combobox", { name: "Search source that led to it by name" }).fill(site);
  await modal.getByRole("option", { name: `+ New source: ${site}` }).click();

  await modal.getByRole("button", { name: "Find person who relayed it" }).click();
  await modal.getByRole("combobox", { name: "Search person who relayed it by name" }).fill(person);
  await modal.getByRole("option", { name: `+ New person: ${person}` }).click();
  await expect(modal.getByText(`${person} (new person)`)).toBeVisible();

  await modal.getByRole("textbox", { name: "How strong is it?" }).fill(note);
  // "Add the citation" gives the panel back to the show's cards (HSA-539); the mark lists the citation.
  await modal.getByRole("button", { name: "Add the citation of the date of the show" }).click();
  await expect(modal).toBeHidden();
  await expect(page.getByRole("button", { name: "Cited 1: the date of the show" })).toHaveAccessibleDescription(new RegExp(`source "${hotline}", via source "${site}", contributor ${person}`));

  const bar = page.getByRole("region", { name: "Unsaved changes" });
  await bar.getByRole("button", { name: "Review and save" }).click();
  for (const title of [`New source: ${hotline}`, `New source: ${site}`, `New person: ${person}`, "Citation of the date of the show New"]) {
    await expect(page.getByRole("checkbox", { name: title })).toBeChecked();
  }
  await page.getByRole("button", { name: "Save 4 changes" }).click();

  type Stored = { source: string; via: string; contributor: string; note: string; place: string | null };
  const read = () =>
    query<Stored>(
      `SELECT s.title AS source, v.title AS via, p.name AS contributor, c.note, c.place FROM citations c JOIN sources s ON s.id = c."sourceId" JOIN sources v ON v.id = c."viaSourceId" JOIN people p ON p.id = c."contributorId" WHERE c."entityId" = $1 AND c.aspect = 'SHOW_DATE'`,
      [showId],
    );
  await expect.poll(async () => (await read()).length).toBe(1);
  expect(await read()).toEqual([{ source: hotline, via: site, contributor: person, note, place: null }]);

  // The public cite block names the source and who reported it.
  await page.goto(`/shows/${slug}?view=sources`);
  await expect(page.getByText(`${hotline}; reported by ${person}`).first()).toBeVisible();
});
