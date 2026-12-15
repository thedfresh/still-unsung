import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { getPlaceEditData } from "@/lib/data/places/edit";
import { placeCounts } from "@/lib/data/places/tree";
import { getPrisma } from "@/lib/db";
import { resetDatabase } from "../support/reset-database";
import { addShow, entity } from "../support/show-builder";

// HSA-537: a place's list card. "Shows here" lists every show at the place and inside it, private
// ones too, each one the count leaves out with its tag; the header counts on the places list's rule.
// Invented data.

const db = getPrisma();
let town: number;
let hall: number;
let bandId: number;
let shows: { counted: number; hidden: number; canceled: number };

async function kind(name: string) {
  return (await db.placeKind.upsert({ where: { name }, create: { name }, update: {} })).id;
}

async function makePlace(name: string, parentId: number | null, placeKindId: number) {
  const id = (await db.place.create({ data: { id: await entity("PLACE"), parentId, placeKindId } })).id;
  await db.placeName.create({ data: { id: await entity("PLACE_NAME"), placeId: id, name, position: 1 } });
  return id;
}

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  const region = await makePlace("Invented State", null, await kind("region"));
  town = await makePlace("Invented Town", region, await kind("city"));
  hall = await makePlace("Invented Hall", town, await kind("theatre"));
  bandId = await entity("BAND");
  await db.band.create({ data: { id: bandId, name: "Invented Band", isHunterBand: true } });
  // Made out of order: the card lists them oldest first.
  shows = {
    canceled: await addShow({ slug: "pc-canceled", year: 1982, month: 2, day: 2, placeId: town, bandId, status: "CANCELED" }),
    hidden: await addShow({ slug: "pc-hidden", year: 1980, month: 4, day: 4, placeId: hall, bandId, isPublic: false }),
    counted: await addShow({ slug: "pc-counted", year: 1978, month: 3, day: 17, placeId: hall, bandId }),
  };
});
afterAll(async () => {
  await db.$disconnect();
});

const rowsOf = async (placeId: number) => (await getPlaceEditData(placeId))!.card;

describe("a place's list card", () => {
  it("lists a private show with its tag, and the header count leaves it out", async () => {
    const card = await rowsOf(hall);
    const here = card.groups.find((group) => group.key === "shows")!;
    expect(here.rows.map((row) => [row.label, row.detail, row.tag ?? null, row.href])).toEqual([
      ["1978-03-17", "Invented Band", null, `/admin/shows/${shows.counted}`],
      ["1980-04-04", "Invented Band", "private", `/admin/shows/${shows.hidden}`],
    ]);
    expect([here.count, here.listed]).toEqual([1, 2]);
    expect(card.line).toBe("Hunter played here at 1 show · 1978");
    expect(card.kind).toBe("Place · theatre · part of Invented Town, Invented State");
  });

  it("rolls up the shows inside, names a show's venue when it is inside, and tags a show that does not count", async () => {
    const card = await rowsOf(town);
    const here = card.groups.find((group) => group.key === "shows")!;
    expect(here.rows.map((row) => [row.label, row.detail, row.tag ?? null])).toEqual([
      ["1978-03-17", "Invented Band · Invented Hall", null],
      ["1980-04-04", "Invented Band · Invented Hall", "private"],
      ["1982-02-02", "Invented Band", "not counted"],
    ]);
    expect(card.groups.find((group) => group.key === "inside")!.rows.map((row) => [row.label, row.href])).toEqual([["Invented Hall", `/admin/places/${hall}`]]);
  });

  it("counts what the places list counts, at a public place and a private one", async () => {
    const listCount = async (id: number) => (await placeCounts(db, "counted")).get(id)?.total ?? 0;
    for (const id of [town, hall]) expect((await rowsOf(id)).groups[0].count).toBe(await listCount(id));
    await db.entity.update({ where: { id: hall }, data: { isPublic: false } });
    const card = await rowsOf(hall);
    expect([card.groups[0].count, await listCount(hall)]).toEqual([0, 0]);
    expect(card.groups[0].rows.map((row) => row.tag)).toEqual(["private", "private"]);
    expect(card.line).toBe("No counted shows here");
  });
});
