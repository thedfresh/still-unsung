import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { expectCleanPage } from "../support/clean-page";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { entity, listValue } from "../support/show-builder";

// S8: the show's own facts in the show editor: one date box with a live preview, the time, the
// order on the date, the show type, the public mark and "Did Hunter perform". Invented data only.
// The editor is for desktop and tablet landscape; these tests run at desktop width.

/** Robert Hunter's person record, found by his key, made once when the database has none. */
async function hunter(): Promise<{ id: number; name: string }> {
  const found = await query<{ id: number; name: string }>(`SELECT id, name FROM people WHERE key = 'robert-hunter'`);
  if (found.length > 0) return found[0];
  const id = await entity("PERSON");
  await query(`INSERT INTO people (id, name, key, "updatedAt") VALUES ($1, 'Robert Hunter', 'robert-hunter', now()) ON CONFLICT (key) DO NOTHING`, [id]);
  return (await query<{ id: number; name: string }>(`SELECT id, name FROM people WHERE key = 'robert-hunter'`))[0];
}

/** An invented show on 1980-11-14, or in 1980 only: a year only never asks the other tests' shows for an order on the date. */
async function seedShow(yearOnly = false) {
  const tag = randomBytes(4).toString("hex");
  const type = async (name: string) => (await query<{ id: number }>(`INSERT INTO show_types (name) VALUES ($1) RETURNING id`, [name]))[0].id;
  const showType = await type(`Concert ${tag}`);
  const otherType = await type(`Party ${tag}`);
  const showId = await entity("SHOW");
  const [month, day] = yearOnly ? [null, null] : [11, 14];
  await query(`INSERT INTO shows (id, "dateYear", "dateMonth", "dateDay", "showTypeId", "updatedAt") VALUES ($1, 1980, $2, $3, $4, now())`, [showId, month, day, showType]);
  return { showId, otherType, otherName: `Party ${tag}`, hunter: await hunter() };
}

test.describe("the show's own facts in the show editor", () => {
  test.beforeEach(async ({ context, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "These tests run at desktop width; the tablet layout has its own tests.");
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("sets the date range with a live preview, the time, the type, the public mark and Hunter's absence, and saves them", async ({ page }) => {
    const seeded = await seedShow();
    await page.goto(`/admin/shows/${seeded.showId}`);
    const form = page.getByRole("region", { name: "The show", exact: true });

    // One date box; the preview says how the page will read it, or what is wrong.
    const date = form.getByRole("textbox", { name: "Date", exact: true });
    await expect(date).toHaveValue("1980-11-14");
    await expect(form.getByText("On the page: November 14, 1980")).toBeVisible();
    await date.fill("1980-13");
    await expect(form.getByText(/whole number from 1 to 12/)).toBeVisible();
    await date.fill("1980-11-14 to 16");
    await form.getByRole("checkbox", { name: "Date not certain" }).check();
    await form.getByRole("combobox", { name: "How sure is the date" }).selectOption("POSSIBLE");
    await expect(form.getByText("On the page: November 14, 1980 to November 16, 1980 (possible)")).toBeVisible();

    await form.getByRole("combobox", { name: /^Time label/ }).fill("Late");
    await form.getByRole("textbox", { name: /^Scheduled time/ }).fill("22:30");
    await form.getByRole("combobox", { name: "How sure is the time" }).selectOption("PROBABLE");
    await form.getByRole("textbox", { name: /^Order on the date/ }).fill("2");
    await form.getByRole("combobox", { name: "Show type" }).selectOption(String(seeded.otherType));
    await form.getByRole("checkbox", { name: /^Public/ }).uncheck();

    // "No" is Hunter's absent entry in the lineup for the show: the lineup section shows it, and takes it back.
    const lineup = page.getByRole("region", { name: "Lineup for the show" });
    await form.getByRole("radio", { name: "No" }).check();
    await lineup.getByRole("button", { name: `Back at this show: ${seeded.hunter.name}` }).click();
    await expect(form.getByRole("radio", { name: "Yes" })).toBeChecked();
    await form.getByRole("radio", { name: "No" }).check();
    await expect(lineup.getByRole("button", { name: `Back at this show: ${seeded.hunter.name}` })).toBeVisible();
    await form.getByRole("combobox", { name: "How sure about Hunter's part" }).selectOption("PROBABLE");
    await expectCleanPage(page);

    await page.getByRole("button", { name: "Review and save" }).click();
    await page.getByRole("button", { name: "Save 2 changes" }).click();
    const stored = () =>
      query<Record<string, unknown>>(
        `SELECT s."dateEndDay", s."dateCertainty"::text AS "dateCertainty", s."timeLabel", s."scheduledTime"::text AS "scheduledTime",
                s."scheduledTimeCertainty"::text AS "timeCertainty", s."orderOnDate", s."showTypeId", e."isPublic",
                s."hunterParticipationCertainty"::text AS "hunterCertainty"
           FROM shows s JOIN entities e ON e.id = s.id WHERE s.id = $1`,
        [seeded.showId],
      );
    await expect.poll(async () => (await stored())[0].dateEndDay).toBe(16);
    expect((await stored())[0]).toEqual({
      dateEndDay: 16,
      dateCertainty: "POSSIBLE",
      timeLabel: "Late",
      scheduledTime: "22:30:00",
      timeCertainty: "PROBABLE",
      orderOnDate: 2,
      showTypeId: seeded.otherType,
      isPublic: false,
      hunterCertainty: "PROBABLE",
    });
    const absent = await query(`SELECT 1 FROM lineup_entries WHERE "showId" = $1 AND "personId" = $2 AND absent`, [seeded.showId, seeded.hunter.id]);
    expect(absent).toHaveLength(1);
  });

  test("sets, changes and clears the event, its kind and how sure the place and status are (HSA-350)", async ({ page }) => {
    const seeded = await seedShow(true);
    const tag = seeded.otherName.split(" ")[1];
    const placeId = await entity("PLACE");
    await query(`INSERT INTO places (id, "updatedAt") VALUES ($1, now())`, [placeId]);
    const nameId = await entity("PLACE_NAME");
    await query(`INSERT INTO place_names (id, "placeId", name, position, "updatedAt") VALUES ($1, $2, $3, 1, now())`, [nameId, placeId, `Test Hall ${tag}`]);
    await query(`UPDATE shows SET "placeId" = $1, "placeNameId" = $2 WHERE id = $3`, [placeId, nameId, seeded.showId]);
    const festival = await listValue("event_kinds", "name", `festival ${tag}`);
    const benefit = await listValue("event_kinds", "name", `benefit ${tag}`);
    const stored = async () =>
      (
        await query<Record<string, unknown>>(
          `SELECT "eventName", "eventKindId", "placeCertainty"::text AS "placeCertainty", "statusCertainty"::text AS "statusCertainty" FROM shows WHERE id = $1`,
          [seeded.showId],
        )
      )[0];
    const form = page.getByRole("region", { name: "The show", exact: true });
    const event = form.getByRole("textbox", { name: /^Event/ });
    const kind = form.getByRole("combobox", { name: "Event kind" });
    // Each step is one change of the show: the bar saves it at once.
    const save = () => page.getByRole("region", { name: "Unsaved changes" }).getByRole("button", { name: "Save 1 change" }).click();

    // Set: the event's name and kind on one line, how sure after the place and the status.
    await page.goto(`/admin/shows/${seeded.showId}`);
    await event.fill(`Test Folk Festival ${tag}`);
    await kind.selectOption({ label: `festival ${tag}` });
    const eventBox = (await event.boundingBox())!;
    const kindBox = (await kind.boundingBox())!;    expect(Math.abs(eventBox.y - kindBox.y)).toBeLessThanOrEqual(2);
    await form.getByRole("combobox", { name: "How sure of the place" }).selectOption("PROBABLE");
    await form.getByRole("combobox", { name: "How sure of the status" }).selectOption("POSSIBLE");
    await expectCleanPage(page);
    await save();
    await expect.poll(stored).toEqual({ eventName: `Test Folk Festival ${tag}`, eventKindId: festival, placeCertainty: "PROBABLE", statusCertainty: "POSSIBLE" });

    // Change: another kind and name; the page opens with the stored values.
    await page.reload();
    await expect(event).toHaveValue(`Test Folk Festival ${tag}`);
    await expect(kind).toHaveValue(String(festival));
    await event.fill(`Test Benefit ${tag}`);
    await kind.selectOption({ label: `benefit ${tag}` });
    await form.getByRole("combobox", { name: "How sure of the status" }).selectOption("CONFIRMED");
    await expect(form.getByRole("combobox", { name: "How sure of the status" }).getByRole("option", { name: "Not known" })).toHaveCount(0);
    await save();
    await expect.poll(stored).toEqual({ eventName: `Test Benefit ${tag}`, eventKindId: benefit, placeCertainty: "PROBABLE", statusCertainty: "CONFIRMED" });

    // Clear: no name and no kind, and both back to confirmed.
    await page.reload();
    await event.fill("");
    await kind.selectOption({ label: "No kind" });
    await form.getByRole("combobox", { name: "How sure of the place" }).selectOption("CONFIRMED");
    await form.getByRole("combobox", { name: "How sure of the status" }).selectOption("CONFIRMED");
    await save();
    await expect.poll(stored).toEqual({ eventName: null, eventKindId: null, placeCertainty: "CONFIRMED", statusCertainty: "CONFIRMED" });
  });

  test("makes a new place and a new band in the same save as the show, and nothing for one dropped before (HSA-335)", async ({ page }) => {
    // A year only: other tests' shows on the full date have no time, and the save would ask for an order on the date.
    const seeded = await seedShow(true);
    const tag = seeded.otherName.split(" ")[1];
    const [placeName, bandName, droppedName] = [`Invented Hall ${tag}`, `Invented Band ${tag}`, `Dropped Band ${tag}`];
    await page.goto(`/admin/shows/${seeded.showId}`);
    const form = page.getByRole("region", { name: "The show", exact: true });
    const makeNew = async (label: string, name: string) => {
      await form.getByRole("button", { name: `Find ${label}` }).click();
      await form.getByRole("combobox", { name: `Search ${label} by name` }).fill(name);
      await form.getByRole("option", { name: `+ new ${label}: ${name}` }).click();
      await expect(form.getByText(`${name} (new ${label})`)).toBeVisible();
    };

    await makeNew("place", placeName);
    await expect(form.getByRole("combobox", { name: "Place name used by this show" })).toHaveValue("-1");
    // A new band dropped from the show before the save is not made.
    await makeNew("band", droppedName);
    await form.getByRole("button", { name: "Clear band" }).click();
    await makeNew("band", bandName);
    await expectCleanPage(page);

    await page.getByRole("button", { name: "Review and save" }).click();
    // The review lists each change as a tick; the server's preview below it names the same records, so look at the ticks.
    await expect(page.getByRole("checkbox", { name: `New place: ${placeName}` })).toBeVisible();
    await expect(page.getByRole("checkbox", { name: `New band: ${bandName}` })).toBeVisible();
    await expect(page.getByRole("checkbox", { name: `New band: ${droppedName}` })).toHaveCount(0);
    await page.getByRole("button", { name: "Save 3 changes" }).click();

    const stored = () =>
      query<{ placeName: string | null; bandName: string | null; sameName: boolean }>(
        `SELECT pn.name AS "placeName", b.name AS "bandName", pn."placeId" = s."placeId" AS "sameName"
           FROM shows s LEFT JOIN place_names pn ON pn.id = s."placeNameId" LEFT JOIN bands b ON b.id = s."bandId" WHERE s.id = $1`,
        [seeded.showId],
      );
    await expect.poll(async () => (await stored())[0].bandName).toBe(bandName);
    expect((await stored())[0]).toEqual({ placeName, bandName, sameName: true });
    expect(await query(`SELECT 1 FROM bands WHERE name = $1`, [droppedName])).toHaveLength(0);
    // After the save the draft points at the stored records: the place now links to its page.
    await expect(form.getByRole("link", { name: placeName }).first()).toBeVisible();
    await expect(form.getByText(`${placeName} (new place)`)).toHaveCount(0);
  });
});
