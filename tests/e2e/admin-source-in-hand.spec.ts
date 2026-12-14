import { randomBytes } from "node:crypto";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { expect, test } from "../support/e2e";
import { openGroups, saveFrameDraft, seedBand, seedSource } from "../support/record-editor-e2e";

// HSA-501: the fact line, the cite popover and the source in hand, on the admin design page. What each
// part does in each state is in `fact-line.test.tsx` and `cite-popover.test.tsx`. Invented data only.

test("the design page shows the fact line, the cite popover and the source in hand", async ({ page, context, baseURL }) => {
  const admin = await seedSignedInUser("ADMIN");
  await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  await page.goto("/admin/design");
  await expect(page.getByRole("heading", { name: "Colour roles" })).toBeVisible();

  // The how-sure word opens its four levels as a keyboard menu.
  const word = page.getByRole("button", { name: "Probable, how sure: the place (gallery)" });
  await word.focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitemradio")).toHaveText(["Confirmed", "Probable", "Possible", "Not known"]);
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Not known, how sure: the place (gallery)" })).toBeFocused();

  // The cite mark opens the popover by the fact; Escape closes it and returns to the mark.
  const mark = page.getByRole("button", { name: "Cite the date of the show (gallery, try it)" });
  await mark.click();
  const popover = page.getByRole("dialog", { name: "Cite the date of the show (gallery, try it)" });
  await expect(popover).toBeVisible();
  await expect(popover).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(popover).toBeHidden();
  await expect(mark).toBeFocused();

  // With a source in hand, the blue strip shows and one click cites it.
  await page.getByRole("button", { name: "Keep a sample source in hand" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Citing: An invented notebook" })).toBeVisible();
  await page.getByRole("button", { name: "Cite the date of the show (gallery, try it) from An invented notebook" }).click();
  await expect(page.getByRole("button", { name: "Cited 1: the date of the show (gallery, try it)" })).toBeVisible();
  await page.getByRole("button", { name: "Stop citing it" }).click();
  await expect(page.getByText("Citing: An invented notebook")).toBeHidden();
});

test("a source kept on one record cites in one click on a record of another type", async ({ page, context, baseURL }) => {
  const admin = await seedSignedInUser("ADMIN");
  await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  const tag = randomBytes(4).toString("hex");
  const title = `Kept Notebook ${tag}`;
  const sourceId = await seedSource(title);
  const [person] = await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ('PERSON') RETURNING id`);
  await query(`INSERT INTO people (id, name, key, "updatedAt") VALUES ($1, $2, $3, now())`, [person.id, `Citing Person ${tag}`, `key-${tag}`]);
  const bandId = await seedBand(`Cited Band ${tag}`);

  // Cite the source on a person, and keep it in hand.
  await page.goto(`/admin/people/${person.id}`);
  await openGroups(page);
  await page.getByRole("button", { name: "Cite the whole of the person", exact: true }).click();
  const popover = page.getByRole("dialog", { name: "Cite the whole of the person" });
  await page.getByRole("button", { name: "Find source" }).click();
  await page.getByRole("combobox", { name: "Search source by name" }).fill(title);
  await page.getByRole("option", { name: title, exact: true }).click();
  await popover.getByRole("checkbox", { name: "Keep this source in hand" }).check();
  await popover.getByRole("button", { name: "Add the citation of the whole of the person" }).click();
  await popover.getByRole("button", { name: /^Close: / }).click();
  await saveFrameDraft(page);
  await expect.poll(async () => (await query(`SELECT 1 FROM citations WHERE "entityId" = $1 AND "sourceId" = $2`, [person.id, sourceId])).length).toBe(1);

  // On a band, the blue strip shows the source and one click cites it: no form opens.
  await page.goto(`/admin/bands/${bandId}`);
  await openGroups(page);
  await expect(page.getByRole("status").filter({ hasText: `Citing: ${title}` })).toBeVisible();
  await page.getByRole("button", { name: `Cite the whole of the band from ${title}`, exact: true }).click();
  await expect(page.getByRole("button", { name: "Cited 1: the whole of the band" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await saveFrameDraft(page);
  await expect.poll(async () => (await query(`SELECT 1 FROM citations WHERE "entityId" = $1 AND "sourceId" = $2`, [bandId, sourceId])).length).toBe(1);
});
