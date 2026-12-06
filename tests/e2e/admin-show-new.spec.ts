import { randomBytes } from "node:crypto";
import { expect, test, type Page } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { checkPage, expectCleanHere } from "../support/public-page";
import { entity } from "../support/show-builder";

// HSA-347: "+ New show" on the admin show list. The least a show needs (the date as known, and
// the place or the band as known), one save through the shared save, then the new show's editor.
// Invented data only. Each test uses a far year of its own, so no other test's show is on its date.

/** A band to pick, a far year of its own, and the usual show type the new show takes. */
async function seed() {
  const tag = randomBytes(4).toString("hex");
  const year = 3000 + (parseInt(tag, 16) % 6000);
  const bandName = `Invented Band ${tag}`;
  await query(`INSERT INTO bands (id, name, "updatedAt") VALUES ($1, $2, now())`, [await entity("BAND"), bandName]);
  await query(`INSERT INTO show_types (name) VALUES ('Public performance') ON CONFLICT (name) DO NOTHING`);
  return { tag, year, bandName };
}

const showsOn = (year: number) => query<{ id: number; dateMonth: number | null; dateDay: number | null; band: string | null; place: string | null }>(
  `SELECT s.id, s."dateMonth", s."dateDay", b.name AS band, pn.name AS place
     FROM shows s LEFT JOIN bands b ON b.id = s."bandId" LEFT JOIN place_names pn ON pn.id = s."placeNameId"
    WHERE s."dateYear" = $1`,
  [year],
);

/** Open the form on the show list. */
async function openForm(page: Page) {
  await page.goto("/admin/shows");
  await page.getByRole("button", { name: "+ New show" }).click();
  return page.getByRole("region", { name: "New show" });
}

/** Pick a stored record, or make a new one with `+ new`. */
async function pick(form: ReturnType<Page["getByRole"]>, label: string, name: string, make = false) {
  await form.getByRole("button", { name: `Find ${label}` }).click();
  await form.getByRole("textbox", { name: `Search ${label} by name` }).fill(name);
  if (make) {
    await form.getByRole("button", { name: `+ new ${label}: ${name}` }).click();
  } else {
    await form.getByRole("button", { name: "Search", exact: true }).click();
    await form.getByRole("button", { name: `Use ${name}` }).click();
  }
}

test.describe("a new show from the admin show list (HSA-347)", () => {
  test.beforeEach(async ({ context, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "The admin editors run at desktop width; checkPage also checks the phone width.");
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("makes a show with only a year and a band, opens its editor, and Undo in History removes it", async ({ page }) => {
    const seeded = await seed();
    await checkPage(page, "/admin/shows");
    const form = await openForm(page);
    await expect(form.getByText("The new show starts public, as every new record does.")).toBeVisible();
    await expectCleanHere(page, "/admin/shows with the new-show form open");

    await form.getByRole("textbox", { name: "Date", exact: true }).fill(String(seeded.year));
    await expect(form.getByText(`On the page: ${seeded.year}`)).toBeVisible();
    await pick(form, "band", seeded.bandName);
    await form.getByRole("button", { name: "Save the new show" }).click();

    await expect(page).toHaveURL(/\/admin\/shows\/\d+$/);
    const [show] = await showsOn(seeded.year);
    expect(show).toMatchObject({ dateMonth: null, dateDay: null, band: seeded.bandName, place: null });
    expect(page.url()).toMatch(new RegExp(`/admin/shows/${show.id}$`));

    await page.getByRole("tab", { name: "History" }).click();
    const [change] = await query<{ id: number }>(`SELECT "changesetId" AS id FROM changeset_items WHERE "tableName" = 'shows' AND "recordId" = $1 AND action = 'CREATE'`, [show.id]);
    const list = page.getByRole("tabpanel").getByRole("list");
    await list.getByRole("button", { name: `Undo change ${change.id}` }).click();
    await list.getByRole("button", { name: `Confirm undo of change ${change.id}` }).click();
    await expect.poll(async () => (await showsOn(seeded.year)).length).toBe(0);
  });

  test("makes a show with a full date and a new place, and asks for what is missing first", async ({ page }) => {
    const seeded = await seed();
    const placeName = `Invented Hall ${seeded.tag}`;
    const form = await openForm(page);

    // Nothing typed: the form asks for the year, then for a place or a band, and saves nothing.
    await form.getByRole("button", { name: "Save the new show" }).click();
    await expect(form.getByRole("alert")).toContainText("Give the date as known: at least the year.");
    await form.getByRole("textbox", { name: "Date", exact: true }).fill(`${seeded.year}-03-14`);
    await form.getByRole("button", { name: "Save the new show" }).click();
    await expect(form.getByRole("alert")).toContainText("Give the place or the band, as known.");

    await pick(form, "place", placeName, true);
    await expect(form.getByText(`${placeName} (new place)`)).toBeVisible();
    await form.getByRole("button", { name: "Save the new show" }).click();
    await expect(page).toHaveURL(/\/admin\/shows\/\d+$/);
    expect(await showsOn(seeded.year)).toEqual([expect.objectContaining({ dateMonth: 3, dateDay: 14, band: null, place: placeName })]);
  });
});
