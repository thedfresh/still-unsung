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

/** The same show with one song of unknown work in its set, so its opened row can be tested. */
async function seedSongShow() {
  const seeded = await seedLineupShow();
  const segmentId = await entity("SEGMENT");
  await query(`INSERT INTO segments (id, "setId", "sortKey", delivery, "updatedAt") VALUES ($1, $2, 'a', 'SUNG', now())`, [segmentId, seeded.setId]);
  return { ...seeded, segmentId };
}

test.describe("who played and sang on one song (HSA-234)", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("marks a member not on the song, adds a guest and a lead vocal, shows only the exceptions as chips, and saves them in one change", async ({ page }) => {
    const seeded = await seedSongShow();
    await page.goto(`/admin/shows/${seeded.showId}`);
    const row = page.getByRole("article", { name: "segment 1" });
    // The plain lineup shows no chip.
    await expect(row.getByRole("list", { name: "Facts of segment 1" })).toHaveCount(0);
    await page.getByRole("button", { name: "More for segment 1" }).click();
    await page.getByRole("menuitem", { name: "Details" }).click();
    const who = page.getByRole("region", { name: "Who played and sang on segment 1" });

    // The inherited member: a click marks, a second click takes it back, a third marks again.
    await expect(who.getByText(seeded.memberName, { exact: true })).toBeVisible();
    await who.getByRole("button", { name: `Not on this song: ${seeded.memberName}` }).click();
    await who.getByRole("button", { name: `Back on this song: ${seeded.memberName}` }).click();
    await who.getByRole("button", { name: `Not on this song: ${seeded.memberName}` }).click();
    await expect(who.getByRole("button", { name: `Back on this song: ${seeded.memberName}` })).toBeVisible();

    // A guest of the song, with the person's default instrument, who sings.
    await who.getByRole("button", { name: "Find person to add to the song" }).click();
    await who.getByRole("textbox", { name: "Search person to add to the song by name" }).fill(seeded.guestName);
    await who.getByRole("button", { name: "Search", exact: true }).click();
    await who.getByRole("button", { name: `Use ${seeded.guestName}` }).click();
    await expect(who.getByRole("checkbox", { name: seeded.instrumentName })).toBeChecked();
    await who.getByRole("checkbox", { name: `${seeded.guestName} sings` }).check();

    // The lead vocal: with no lead yet, the next singer is added as lead (HSA-353).
    await expect(who.getByRole("combobox", { name: "Add the next singer as" })).toHaveValue("LEAD");
    await who.getByRole("button", { name: "Find singer to add" }).click();
    await who.getByRole("textbox", { name: "Search singer to add by name" }).fill(seeded.guestName);
    await who.getByRole("button", { name: "Search", exact: true }).click();
    await who.getByRole("button", { name: `Use ${seeded.guestName}` }).click();

    const chips = row.getByRole("list", { name: "Facts of segment 1" });
    await expect(chips.getByText(`+ ${seeded.guestName}`)).toBeVisible();
    await expect(chips.getByText(`${seeded.guestName} sings`)).toBeVisible();
    await expect(chips.getByText(`− ${seeded.memberName}`)).toBeVisible();
    await expect(chips.getByText(`lead: ${seeded.guestName}`)).toBeVisible();
    await expectCleanPage(page);

    await page.getByRole("button", { name: "Review and save" }).click();
    await page.getByRole("button", { name: "Save 3 changes" }).click();
    await expect.poll(async () => (await query(`SELECT 1 FROM lineup_entries WHERE "segmentId" = $1`, [seeded.segmentId])).length).toBe(2);
    const vocals = await query<{ personId: number; role: string }>(`SELECT "personId", role::text AS role FROM vocal_entries WHERE "segmentId" = $1`, [seeded.segmentId]);
    expect(vocals).toEqual([{ personId: seeded.guest, role: "LEAD" }]);
    const entries = await query<{ personId: number; absent: boolean; sings: boolean }>(`SELECT "personId", absent, sings FROM lineup_entries WHERE "segmentId" = $1 ORDER BY id`, [seeded.segmentId]);
    expect(entries).toEqual([
      { personId: seeded.member, absent: true, sings: false },
      { personId: seeded.guest, absent: false, sings: true },
    ]);
  });
});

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

  test("makes a new person in the lineup and on the bill, with a key from the name, in one save (HSA-326)", async ({ page }) => {
    const seeded = await seedLineupShow();
    const name = `Newcomer ${seeded.tag}`;
    // A person already holds the key the name gives: the new key takes the first free number.
    const key = `newcomer-${seeded.tag}`;
    await query(`INSERT INTO people (id, name, key, "updatedAt") VALUES ($1, 'Other', $2, now())`, [await entity("PERSON"), key]);
    await page.goto(`/admin/shows/${seeded.showId}`);
    const section = page.getByRole("region", { name: "Lineup for the show" });
    await section.getByRole("button", { name: "Find person to add to the show" }).click();
    await section.getByRole("textbox", { name: "Search person to add to the show by name" }).fill(name);
    await section.getByRole("button", { name: `+ new person: ${name}` }).click();
    await expect(section.getByText(`${name} (new person)`)).toBeVisible();

    // The same name on the bill is the same new person.
    const bill = page.getByRole("region", { name: "The bill" });
    await bill.getByRole("combobox", { name: "The act is" }).selectOption("person");
    await bill.getByRole("button", { name: "Find act" }).click();
    await bill.getByRole("textbox", { name: "Search act by name" }).fill(name);
    await bill.getByRole("button", { name: `+ new person: ${name}` }).click();
    await bill.getByRole("button", { name: "Add to the bill" }).click();

    await page.getByRole("button", { name: "Review and save" }).click();
    await page.getByRole("button", { name: "Save 3 changes" }).click();
    const made = () => query<{ id: number; key: string }>(`SELECT id, key FROM people WHERE name = $1`, [name]);
    await expect.poll(async () => (await made()).length).toBe(1);
    const [person] = await made();
    expect(person.key).toBe(`${key}-2`);
    const used = await query(
      `SELECT 1 FROM lineup_entries WHERE "showId" = $1 AND "personId" = $2 UNION ALL SELECT 1 FROM bill_entries WHERE "showId" = $1 AND "actPersonId" = $2`,
      [seeded.showId, person.id],
    );
    expect(used).toHaveLength(2);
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

  test("sets a member's instruments, sings, counts as and how sure for the show, and adds a new band to the bill, in one save (HSA-354)", async ({ page }) => {
    const seeded = await seedLineupShow();
    const bandName = `Invented Openers ${seeded.tag}`;
    await page.goto(`/admin/shows/${seeded.showId}`);
    const section = page.getByRole("region", { name: "Lineup for the show" });

    // One line for the member: what they play opens the check boxes.
    await section.getByRole("button", { name: `${seeded.memberName} plays no instruments` }).click();
    await section.getByRole("checkbox", { name: seeded.instrumentName }).check();
    await section.getByRole("checkbox", { name: `${seeded.memberName} sings` }).check();
    await section.getByRole("combobox", { name: `${seeded.memberName} counts as` }).selectOption("GUEST");
    await section.getByRole("combobox", { name: `How sure about ${seeded.memberName}` }).selectOption("PROBABLE");
    await expectCleanPage(page);

    // A band the archive does not have yet, made on the bill.
    const bill = page.getByRole("region", { name: "The bill" });
    await bill.getByRole("button", { name: "Find act" }).click();
    await bill.getByRole("textbox", { name: "Search act by name" }).fill(bandName);
    await bill.getByRole("button", { name: `+ new band: ${bandName}` }).click();
    await bill.getByRole("button", { name: "Add to the bill" }).click();
    await expect(bill.getByText(`${bandName} (new band)`)).toBeVisible();

    await page.getByRole("button", { name: "Review and save" }).click();
    await page.getByRole("button", { name: "Save 3 changes" }).click();
    const entries = () =>
      query<{ absent: boolean; sings: boolean; certainty: string; memberOverride: string | null; instruments: number }>(
        `SELECT l.absent, l.sings, l.certainty::text AS certainty, l."memberOverride"::text AS "memberOverride",
                (SELECT count(*)::int FROM lineup_instruments i WHERE i."lineupEntryId" = l.id) AS instruments
           FROM lineup_entries l WHERE l."showId" = $1 AND l."personId" = $2`,
        [seeded.showId, seeded.member],
      );
    await expect.poll(async () => (await entries()).length).toBe(1);
    expect(await entries()).toEqual([{ absent: false, sings: true, certainty: "PROBABLE", memberOverride: "GUEST", instruments: 1 }]);
    const acts = await query(`SELECT 1 FROM bill_entries e JOIN bands b ON b.id = e."actBandId" WHERE e."showId" = $1 AND b.name = $2`, [seeded.showId, bandName]);
    expect(acts).toHaveLength(1);

    // On reload, the member's line shows the instrument picked for this show.
    await page.reload();
    await expect(page.getByRole("region", { name: "Lineup for the show" }).getByRole("button", { name: `${seeded.memberName} plays ${seeded.instrumentName}` })).toBeVisible();
  });
});
