import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getMorePublicShows } from "@/lib/data/public/show";
import { moreShowIds } from "@/lib/data/shows/more-shows";
import { getPrisma } from "@/lib/db";
import { query } from "../support/auth-fixtures";
import { resetDatabase } from "../support/reset-database";
import { addShow, entity } from "../support/show-builder";

// More shows of the Complete view (HSA-568, HSA-570): the other shows on the same date, and the
// counted shows at the show's place and by its band. Invented data only.

const db = getPrisma();
const ids = { main: 0, sameDate: 0, hidden: 0, placeBefore: 0, placeAfter: 0, bandBefore: 0, bandAfter: 0, yearOnly: 0, otherYearOnly: 0 };

async function band(name: string): Promise<number> {
  const id = await entity("BAND");
  await query(`INSERT INTO bands (id, name, slug, "isHunterBand", "updatedAt") VALUES ($1, $2, $3, true, now())`, [id, name, name.toLowerCase().replace(/ /g, "-")]);
  return id;
}

async function place(name: string): Promise<number> {
  const id = await entity("PLACE");
  await query(`INSERT INTO places (id, "updatedAt") VALUES ($1, now())`, [id]);
  await query(`INSERT INTO place_names (id, "placeId", name, position, "updatedAt") VALUES ($1, $2, $3, 1, now())`, [await entity("PLACE_NAME"), id, name]);
  return id;
}

beforeAll(async () => {
  await resetDatabase(db);
  const hall = await place("Invented Hall");
  const barn = await place("Invented Barn");
  const comfort = await band("Invented Band");
  const other = await band("Other Band");
  ids.placeBefore = await addShow({ slug: "1980-01-01-hall", year: 1980, month: 1, day: 1, placeId: hall, bandId: other });
  ids.bandBefore = await addShow({ slug: "1980-02-01-band", year: 1980, month: 2, day: 1, placeId: barn, bandId: comfort });
  ids.main = await addShow({ slug: "1980-03-01-main", year: 1980, month: 3, day: 1, placeId: hall, bandId: comfort, timeLabel: "Early" });
  ids.sameDate = await addShow({ slug: "1980-03-01-late", year: 1980, month: 3, day: 1, placeId: barn, bandId: other, timeLabel: "Late" });
  ids.hidden = await addShow({ slug: "1980-03-01-hidden", year: 1980, month: 3, day: 1, placeId: hall, bandId: comfort, isPublic: false });
  ids.placeAfter = await addShow({ slug: "1980-04-01-hall", year: 1980, month: 4, day: 1, placeId: hall, bandId: other });
  ids.bandAfter = await addShow({ slug: "1980-05-01-band", year: 1980, month: 5, day: 1, placeId: barn, bandId: comfort });
  ids.yearOnly = await addShow({ slug: "1981-year", year: 1981 });
  ids.otherYearOnly = await addShow({ slug: "1981-year-2", year: 1981 });
});
afterAll(async () => {
  await db.$disconnect();
});

describe("moreShowIds", () => {
  it("finds the other visible shows of the date, and the show's place and band", async () => {
    const more = await moreShowIds(ids.main, db);
    expect(more?.sameDate).toEqual([ids.sameDate]);
    expect(more?.placeId).not.toBeNull();
    expect(more?.bandId).not.toBeNull();
  });

  it("gives no same-date shows to a show with only a year, and nothing for a hidden show", async () => {
    expect(await moreShowIds(ids.yearOnly, db)).toEqual({ sameDate: [], placeId: null, bandId: null });
    expect(await moreShowIds(ids.hidden, db)).toBeNull();
  });
});

describe("getMorePublicShows", () => {
  it("names each same-date show by its date and place, and counts the public shows at the place and by the band", async () => {
    const more = await getMorePublicShows(ids.main, db);
    expect(more?.sameDate.map((one) => one.slug)).toEqual(["1980-03-01-late"]);
    // The hall: before, main, after (the hidden show does not count). The band: before, main, after.
    expect(more?.placeShows).toBe(3);
    expect(more?.bandShows).toBe(3);
    expect(JSON.stringify(more)).not.toMatch(/song/i);
  });
});
