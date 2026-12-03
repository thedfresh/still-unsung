import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { searchPicker } from "@/lib/data/picker";
import { find, suggest } from "@/lib/data/search";
import { getPrisma } from "@/lib/db";
import { HUNTER_KEY } from "@/lib/people/hunter";
import { query } from "../support/auth-fixtures";
import { queryCounter } from "../support/query-counter";
import { resetDatabase } from "../support/reset-database";
import { addShow, entity, listValue, row, songWorkKind } from "../support/show-builder";

// The search module (HSA-303): one name rule for the public search; dates in the forms readers
// type; every public show found and marked; a private record never found. Invented data only.

const db = getPrisma();

const { client: counting, reset, count } = queryCounter();

const ids = { took: 0, canceled: 0, secretShow: 0, absent: 0, festival: 0, yearOnly: 0 };

async function work(title: string, slug: string, over: { isPublic?: boolean; other?: string[]; match?: string[] } = {}): Promise<number> {
  const id = await entity("WORK", over.isPublic ?? true);
  await row("works", ["id", "title", "slug", "workKindId", "otherNames", "shownOtherNames", "matchSpellings"], [id, title, slug, await songWorkKind(), over.other ?? [], [], over.match ?? []]);
  return id;
}

async function person(name: string, key: string, slug: string, over: { isPublic?: boolean; other?: string[] } = {}): Promise<number> {
  const id = await entity("PERSON", over.isPublic ?? true);
  await row("people", ["id", "name", "key", "slug", "otherNames"], [id, name, key, slug, over.other ?? []]);
  return id;
}

beforeAll(async () => {
  await resetDatabase(db);
  await work("Café Mélange", "cafe-melange", { other: ["Cafe Blend"], match: ["Kafe Melanj"] });
  await work("Hidden Waltz", "hidden-waltz", { isPublic: false, match: ["Hiddn Waltz"] });
  await person("Ana Núñez", "ana-nunez", "ana-nunez", { other: ["Annie N."] });
  await person("Secret Sam", "secret-sam", "secret-sam", { isPublic: false });
  const hunter = await person("Test Hunter", HUNTER_KEY, "test-hunter");
  const band = await entity("BAND");
  await row("bands", ["id", "name", "slug"], [band, "The Invented Band", "invented-band"]);
  const place = await entity("PLACE");
  await row("places", ["id", "slug"], [place, "uncle-test-hall"]);
  const nameId = await entity("PLACE_NAME");
  await row("place_names", ["id", "placeId", "name", "position"], [nameId, place, "Uncle Test's Hall", 1]);

  ids.took = await addShow({ slug: "1980-02-04", year: 1980, month: 2, day: 4, orderOnDate: 1, placeId: place });
  await query(`UPDATE shows SET "placeNameId" = $1 WHERE id = $2`, [nameId, ids.took]);
  ids.canceled = await addShow({ slug: "1980-02-04-2", year: 1980, month: 2, day: 4, orderOnDate: 2, status: "CANCELED" });
  ids.secretShow = await addShow({ slug: "1980-02-04-3", year: 1980, month: 2, day: 4, orderOnDate: 3, isPublic: false });
  ids.absent = await addShow({ slug: "1980-03-01", year: 1980, month: 3, day: 1 });
  await row("lineup_entries", ["id", "personId", "showId", "absent"], [await entity("LINEUP_ENTRY"), hunter, ids.absent, true]);
  ids.festival = await addShow({ slug: "1997-07-04", year: 1997, month: 7, day: 4 });
  ids.yearOnly = await addShow({ slug: "1981-xx-xx", year: 1981 });

  const group = await entity("SHOW_GROUP");
  await row("show_groups", ["id", "name", "showGroupKindId", "slug"], [group, "Invented Festival", await listValue("show_group_kinds", "name", "festival"), "invented-festival"]);
  for (const showId of [ids.festival, ids.canceled]) {
    await row("show_group_members", ["id", "showGroupId", "showId"], [await entity("SHOW_GROUP_MEMBER"), group, showId], false);
  }
});
afterAll(async () => {
  await counting.$disconnect();
  await db.$disconnect();
});

const labels = async (text: string) => (await suggest(text, db)).items.map((item) => item.label);

describe("one name rule", () => {
  it("finds a name without its accents or case", async () => {
    expect(await labels("CAFE melange")).toEqual(["Café Mélange"]);
    expect(await labels("nunez")).toEqual(["Ana Núñez"]);
  });

  it("finds a work by an other name and by a match spelling, and shows only the title", async () => {
    expect(await labels("cafe blend")).toEqual(["Café Mélange"]);
    const bySpelling = await suggest("kafe melanj", db);
    expect(bySpelling.items.map((item) => item.label)).toEqual(["Café Mélange"]);
    expect(JSON.stringify(bySpelling)).not.toContain("Kafe");
    expect(JSON.stringify(await find("kafe melanj", db))).not.toContain("Kafe");
  });

  it("finds a person by an other name, a band, a place by any name and an event", async () => {
    expect(await labels("annie")).toEqual(["Ana Núñez"]);
    expect(await labels("invented band")).toEqual(["The Invented Band"]);
    expect(await labels("uncle tests")).toEqual(["Uncle Test's Hall"]);
    expect(await labels("invented fest")).toEqual(["Invented Festival"]);
  });

  it("links a record to its address", async () => {
    const [item] = (await suggest("melange", db)).items;
    expect(item).toMatchObject({ kindWord: "Song", href: "/songs/cafe-melange" });
  });

  it("never finds a private record, by name, other name or match spelling", async () => {
    for (const text of ["hidden", "hiddn waltz", "secret sam", "secret"]) {
      expect(await labels(text), text).toEqual([]);
      const found = await find(text, db);
      expect(found.groups, text).toEqual([]);
    }
  });
});

describe("dates in the forms readers type", () => {
  it.each(["1980-02-04", "2/4/80", "2/4/1980", "Feb 4 1980", "February 4, 1980", "4 Feb 1980"])("finds the public shows of the day from %s", async (text) => {
    const found = await find(text, db);
    expect(found.shows.map((show) => show.id)).toEqual([ids.took, ids.canceled]);
    expect(found.date).toEqual({ words: "February 4, 1980", href: "/shows/1980-02-04" });
  });

  it("never finds a private show, and marks a canceled show", async () => {
    const found = await find("1980-02-04", db);
    expect(found.shows.map((show) => show.id)).not.toContain(ids.secretShow);
    expect(found.shows.map((show) => show.notice)).toEqual([null, "Canceled"]);
    expect(found.shows[0].label).toBe("February 4, 1980, Uncle Test's Hall");
    expect(found.shows[0].href).toBe("/shows/1980-02-04");
  });

  it("finds a Hunter-absent show and marks it", async () => {
    const found = await find("Mar 1 1980", db);
    expect(found.shows).toMatchObject([{ id: ids.absent, notice: "Hunter did not perform at this show" }]);
  });

  it("finds a month and a year; a year-only show is in its year, not in a month", async () => {
    expect((await find("1980-02", db)).shows.map((show) => show.id)).toEqual([ids.took, ids.canceled]);
    expect((await find("1981", db)).shows.map((show) => show.id)).toEqual([ids.yearOnly]);
    expect((await find("1981-05", db)).shows).toEqual([]);
  });

  it("a date gives its page with no query", async () => {
    reset();
    expect(await suggest("2/4/80", counting)).toMatchObject({ date: { href: "/shows/1980-02-04" }, items: [] });
    expect(count()).toBe(0);
  });
});

describe("text that folds to nothing", () => {
  it.each(["?", "&", "日本語"])("matches no record for %s", async (text) => {
    expect(await suggest(text, db)).toEqual({ date: null, items: [] });
    expect(await find(text, db)).toMatchObject({ groups: [], events: [], shows: [] });
    expect(await searchPicker("work", text, db)).toEqual([]);
  });
});

describe("shows found by an event name", () => {
  it("lists every public show of the event, marked when it does not count", async () => {
    const found = await find("invented festival", db);
    expect(found.events).toHaveLength(1);
    const shows = found.events[0].shows;
    expect(shows.map((show) => show.id)).toEqual([ids.canceled, ids.festival]);
    expect(shows.map((show) => show.notice)).toEqual(["Canceled", null]);
  });
});

describe("suggest", () => {
  it("makes one query and reads no whole-archive pass", async () => {
    reset();
    const result = await suggest("cafe", counting);
    expect(result.items.map((item) => item.label)).toEqual(["Café Mélange"]);
    expect(count()).toBe(1);
  });

  it("gives nothing, with no query, for an empty text", async () => {
    reset();
    expect(await suggest("   ", counting)).toEqual({ date: null, items: [] });
    expect(count()).toBe(0);
  });
});
