import { describe, expect, it } from "vitest";
import { createShow } from "@/lib/data/shows/new-show";
import { BLANK_NEW_SHOW, type NewShowFields } from "@/lib/shows/new-show";
import { NEW_RECORD_ID } from "@/lib/records/new-records";
import { madeInSave } from "../support/made-in-save";
import { entity, showTypeId } from "../support/show-builder";

// HSA-347: a new show from the admin show list, through the shared save (every save rule, one
// changeset, Undo). Invented data only.

const { db, undo } = madeInSave();
const evidence = { ownKnowledge: true };

/** The admin seeded by `madeInSave`. */
const admin = async () => {
  const user = await db.user.findFirstOrThrow({ where: { role: "ADMIN" } });
  return { id: user.id, email: user.email, name: null, role: "ADMIN" as const, via: "session" as const };
};

/** Make a show through the form's save as the admin; fails the test when it is not saved. */
async function make(fields: Partial<NewShowFields>) {
  const user = await admin();
  await showTypeId();
  const result = await createShow({ ...BLANK_NEW_SHOW, ...fields, evidence }, async () => user);
  if (result.status !== "saved") throw new Error(`not saved: ${JSON.stringify(result)}`);
  return result;
}

const inventedBand = async () => (await db.band.create({ data: { id: await entity("BAND"), name: "Invented Band" } })).id;

async function inventedPlace() {
  const placeId = (await db.place.create({ data: { id: await entity("PLACE") } })).id;
  await db.placeName.create({ data: { id: await entity("PLACE_NAME"), placeId, name: "Old Invented Hall", position: 1 } });
  const latest = await db.placeName.create({ data: { id: await entity("PLACE_NAME"), placeId, name: "Invented Hall", position: 2 } });
  return { placeId, latestNameId: latest.id };
}

describe("a new show from the admin show list", () => {
  it("makes a show with only a year and a band, with the usual show type and its slug; Undo removes it", async () => {
    const bandId = await inventedBand();
    const usual = await showTypeId();
    const { showId, changesetId } = await make({ date: "1979", band: { id: bandId, label: "Invented Band" } });
    const show = await db.show.findUniqueOrThrow({ where: { id: showId }, include: { entity: true } });
    expect([show.dateYear, show.dateMonth, show.dateDay, show.bandId, show.placeId, show.showTypeId, show.orderOnDate]).toEqual([1979, null, null, bandId, null, usual, null]);
    expect(show.slug).toBe("1979-xx-xx");
    expect((await undo(changesetId)).status).toBe("undone");
    expect(await db.show.count()).toBe(0);
  });

  it("makes a show with a full date and a place, which takes the place's latest name", async () => {
    const { placeId, latestNameId } = await inventedPlace();
    const { showId } = await make({ date: "1980-02-04", dateCertainty: "PROBABLE", place: { id: placeId, label: "Invented Hall" } });
    const show = await db.show.findUniqueOrThrow({ where: { id: showId } });
    expect([show.dateYear, show.dateMonth, show.dateDay, show.dateCertainty, show.placeId, show.placeNameId, show.bandId]).toEqual([1980, 2, 4, "PROBABLE", placeId, latestNameId, null]);
    expect(show.slug).toBe("1980-02-04");
  });

  it("gives a second show on the same date the next order, and the first show order 1; Undo puts both back", async () => {
    const bandId = await inventedBand();
    const band = { id: bandId, label: "Invented Band" };
    const first = await make({ date: "1980-02-04", band });
    expect((await db.show.findUniqueOrThrow({ where: { id: first.showId } })).orderOnDate).toBeNull();
    const second = await make({ date: "1980-02-04", band });
    const orders = async () => (await db.show.findMany({ orderBy: { id: "asc" }, select: { orderOnDate: true } })).map((s) => s.orderOnDate);
    expect(await orders()).toEqual([1, 2]);
    const third = await make({ date: "1980-02-04", band });
    expect(await orders()).toEqual([1, 2, 3]);
    expect((await undo(third.changesetId)).status).toBe("undone");
    expect((await undo(second.changesetId)).status).toBe("undone");
    expect(await orders()).toEqual([null]);
  });

  it("makes a new place and a new band typed in the pickers in the same change", async () => {
    const { showId, changesetId } = await make({ date: "1981-03", place: { id: NEW_RECORD_ID, label: "Invented Barn" }, band: { id: NEW_RECORD_ID, label: "Invented Trio" } });
    const show = await db.show.findUniqueOrThrow({ where: { id: showId }, include: { place: { include: { names: true } }, band: true } });
    expect([show.place?.names.map((n) => n.name), show.placeNameId === show.place?.names[0].id, show.band?.name]).toEqual([["Invented Barn"], true, "Invented Trio"]);
    expect((await undo(changesetId)).status).toBe("undone");
    expect([await db.show.count(), await db.place.count(), await db.band.count()]).toEqual([0, 0, 0]);
  });

  it("refuses a form with no year, or with neither place nor band, and saves nothing", async () => {
    const user = await admin();
    const bandId = await inventedBand();
    const noYear = await createShow({ ...BLANK_NEW_SHOW, band: { id: bandId, label: "Invented Band" }, evidence }, async () => user);
    expect(noYear).toEqual({ status: "blocked", messages: ["Give the date as known: at least the year."] });
    const nothing = await createShow({ ...BLANK_NEW_SHOW, date: "1980", evidence }, async () => user);
    expect(nothing).toEqual({ status: "blocked", messages: ["Give the place or the band, as known."] });
    expect(await db.show.count()).toBe(0);
  });
});
