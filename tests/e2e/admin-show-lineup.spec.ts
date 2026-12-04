import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { expectCleanPage } from "../support/clean-page";
import { query, seedSignedInUser } from "../support/auth-fixtures";

// HSA-233: the lineup of a show and of a set in the show editor. The band's members are read,
// never typed; the draft holds the exceptions (an absent member, a guest). Invented data only.
// Each test runs at phone, tablet and desktop widths (the projects in playwright.config.ts).

async function entity(kind: string): Promise<number> {
  return (await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ($1::"EntityKind") RETURNING id`, [kind]))[0].id;
}

/** A show of 1980 by a band with one member, one guest person with a default instrument, and one set. */
async function seedLineupShow() {
  const tag = randomBytes(4).toString("hex");
  const showType = (await query<{ id: number }>(`INSERT INTO show_types (name) VALUES ($1) RETURNING id`, [`show type ${tag}`]))[0].id;
  const setType = (await query<{ id: number }>(`INSERT INTO set_types (name, "displayName") VALUES ($1, 'First set') RETURNING id`, [`set type ${tag}`]))[0].id;
  const instrument = (await query<{ id: number }>(`INSERT INTO instruments (name, "displayName") VALUES ($1, $2) RETURNING id`, [`guitar-${tag}`, `Guitar ${tag}`]))[0].id;
  const bandId = await entity("BAND");
  await query(`INSERT INTO bands (id, name, "updatedAt") VALUES ($1, $2, now())`, [bandId, `Lineup Band ${tag}`]);
  const person = async (name: string) => {
    const id = await entity("PERSON");
    await query(`INSERT INTO people (id, name, key, "updatedAt") VALUES ($1, $2, $3, now())`, [id, name, `${name.toLowerCase().replace(/\W+/g, "-")}-${tag}`]);
    return id;
  };
  const member = await person(`Mia Member ${tag}`);
  const guest = await person(`Gus Guest ${tag}`);
  await query(`INSERT INTO person_instruments ("personId", "instrumentId") VALUES ($1, $2)`, [guest, instrument]);
  const entry = await entity("LINEUP_ENTRY");
  await query(`INSERT INTO lineup_entries (id, "personId", "bandId", "dateYear", "updatedAt") VALUES ($1, $2, $3, 1975, now())`, [entry, member, bandId]);
  const showId = await entity("SHOW");
  await query(`INSERT INTO shows (id, "dateYear", "dateMonth", "dateDay", "bandId", "showTypeId", "updatedAt") VALUES ($1, 1980, 11, 14, $2, $3, now())`, [showId, bandId, showType]);
  const setId = await entity("SET");
  await query(`INSERT INTO sets (id, "showId", position, "setTypeId", "updatedAt") VALUES ($1, $2, 1, $3, now())`, [setId, showId, setType]);
  return { tag, showId, setId, member, guest, memberName: `Mia Member ${tag}`, guestName: `Gus Guest ${tag}`, instrumentName: `Guitar ${tag}` };
}

test.describe("the lineup in the show editor", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("shows the band's members, and is clean at this width", async ({ page }) => {
    const seeded = await seedLineupShow();
    await page.goto(`/admin/shows/${seeded.showId}`);
    const section = page.getByRole("region", { name: "Lineup for the show" });
    await expect(section.getByText(seeded.memberName, { exact: true })).toBeVisible();
    await expect(section.getByRole("link", { name: /Lineup Band/ })).toBeVisible();
    await expectCleanPage(page);
  });

  test("marks a member absent and adds a guest to the show and to a set, then saves them in one change", async ({ page }) => {
    const seeded = await seedLineupShow();
    await page.goto(`/admin/shows/${seeded.showId}`);
    const section = page.getByRole("region", { name: "Lineup for the show" });

    // A click marks the member absent; a second click takes it back; a third marks again.
    const absent = section.getByRole("button", { name: `Not at this show: ${seeded.memberName}` });
    await absent.click();
    await expect(section.getByRole("button", { name: `Back at this show: ${seeded.memberName}` })).toBeVisible();
    await section.getByRole("button", { name: `Back at this show: ${seeded.memberName}` }).click();
    await section.getByRole("button", { name: `Not at this show: ${seeded.memberName}` }).click();

    // A guest: the person's default instrument is copied in.
    await section.getByRole("button", { name: "Find person to add to the show" }).click();
    await section.getByRole("textbox", { name: "Search person to add to the show by name" }).fill(seeded.guestName);
    await section.getByRole("button", { name: "Search", exact: true }).click();
    await section.getByRole("button", { name: `Use ${seeded.guestName}` }).click();
    await expect(section.getByRole("checkbox", { name: seeded.instrumentName })).toBeChecked();
    await section.getByRole("checkbox", { name: `${seeded.guestName} sings` }).check();
    await section.getByRole("combobox", { name: `How sure about ${seeded.guestName}` }).selectOption("PROBABLE");

    // The same guest for the whole set.
    const set = page.getByRole("region", { name: /Set 1/ });
    await set.getByText("Someone for this whole set").click();
    await set.getByRole("button", { name: "Find person to add to the set" }).click();
    await set.getByRole("textbox", { name: "Search person to add to the set by name" }).fill(seeded.guestName);
    await set.getByRole("button", { name: "Search", exact: true }).click();
    await set.getByRole("button", { name: `Use ${seeded.guestName}` }).click();

    await page.getByRole("button", { name: "Review and save" }).click();
    await expect(page.getByText(`Not at the show: ${seeded.memberName}`).first()).toBeVisible();
    await page.getByRole("button", { name: "Save 3 changes" }).click();
    const stored = () => query(`SELECT 1 FROM lineup_entries WHERE "showId" = $1 OR "setId" = $2`, [seeded.showId, seeded.setId]);
    await expect.poll(async () => (await stored()).length).toBe(3);
    await expect(page.getByRole("button", { name: `Back at this show: ${seeded.memberName}` })).toBeVisible();

    const rows = await query<{ personId: number; absent: boolean; sings: boolean; certainty: string; showId: number | null; setId: number | null; instruments: number }>(
      `SELECT l."personId", l.absent, l.sings, l.certainty::text AS certainty, l."showId", l."setId",
              (SELECT count(*)::int FROM lineup_instruments i WHERE i."lineupEntryId" = l.id) AS instruments
         FROM lineup_entries l WHERE l."showId" = $1 OR l."setId" = $2 ORDER BY l.id`,
      [seeded.showId, seeded.setId],
    );
    expect(rows).toEqual([
      { personId: seeded.member, absent: true, sings: false, certainty: "CONFIRMED", showId: seeded.showId, setId: null, instruments: 0 },
      { personId: seeded.guest, absent: false, sings: true, certainty: "PROBABLE", showId: seeded.showId, setId: null, instruments: 1 },
      { personId: seeded.guest, absent: false, sings: false, certainty: "CONFIRMED", showId: null, setId: seeded.setId, instruments: 1 },
    ]);
  });
});
