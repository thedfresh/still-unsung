import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { dateShows, eventShows } from "@/lib/data/public/search-shows";
import { adminSearch, find, suggest } from "@/lib/data/search";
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

async function work(title: string, slug: string, over: { isPublic?: boolean; other?: string[]; shown?: string[]; match?: string[] } = {}): Promise<number> {
  const id = await entity("WORK", over.isPublic ?? true);
  await row("works", ["id", "title", "slug", "workKindId", "otherNames", "shownOtherNames", "matchSpellings"], [id, title, slug, await songWorkKind(), over.other ?? [], over.shown ?? [], over.match ?? []]);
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
  await work("Shown Names Song", "shown-names-song", { other: ["Public Alias", "Quiet Alias"], shown: ["Public Alias"], match: ["Publik Alias"] });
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

  // An event is a name on its shows (item 147). A name that only a private show holds is never found.
  const festival = await listValue("event_kinds", "name", "festival");
  for (const showId of [ids.festival, ids.canceled]) {
    await query(`UPDATE shows SET "eventName" = 'Invented Festival', "eventKindId" = $2 WHERE id = $1`, [showId, festival]);
  }
  await query(`UPDATE shows SET "eventName" = 'Hidden Jamboree' WHERE id = $1`, [ids.secretShow]);
});
afterAll(async () => {
  await counting.$disconnect();
  await db.$disconnect();
});

const labels = async (text: string) => (await suggest(text, db)).items.map((item) => item.label);

describe("one name rule", () => {

  it("finds a work by an other name and by a match spelling, and shows only the title", async () => {
    expect(await labels("cafe blend")).toEqual(["Café Mélange"]);
    const bySpelling = await suggest("kafe melanj", db);
    expect(bySpelling.items.map((item) => item.label)).toEqual(["Café Mélange"]);
    expect(JSON.stringify(bySpelling)).not.toContain("Kafe");
    expect(JSON.stringify(await find("kafe melanj", db))).not.toContain("Kafe");
  });

  it("reads a whole match only from a name the page shows, never from a hidden name or a spelling", async () => {
    const rankOf = async (text: string) => (await find(text, db)).groups.flatMap((group) => group.items).find((item) => item.label === "Shown Names Song")?.rank;
    expect(await rankOf("shown names song")).toBe(0);
    expect(await rankOf("public alias")).toBe(0);
    expect(await rankOf("quiet alias")).toBe(3);
    expect(await rankOf("publik alias")).toBe(3);
  });

  it("never finds a private record, by name, other name or match spelling", async () => {
    for (const text of ["hidden", "hiddn waltz", "secret sam", "secret"]) {
      expect(await labels(text), text).toEqual([]);
      const found = await find(text, db);
      expect(found.groups, text).toEqual([]);
    }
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

  it("gives the same shows as cards, each with its notice when it does not count", async () => {
    const [event] = await eventShows((await find("invented festival", db)).events, db);
    expect(event.cards.map((card) => [card.id, card.statusWords])).toEqual([[ids.canceled, "Canceled"], [ids.festival, null]]);
  });

  it("keeps the notice of a show Hunter did not perform at on its card", async () => {
    const found = await find("1980-03-01", db);
    const notice = found.shows.find((show) => show.id === ids.absent)?.notice;
    expect(notice).toBeTruthy();
    expect((await dateShows(found, db))?.cards.find((card) => card.id === ids.absent)?.statusWords).toBe(notice);
  });

  it("never finds an event name that only private shows hold", async () => {
    expect((await find("hidden jamboree", db)).events).toEqual([]);
    expect(await labels("jamboree")).toEqual([]);
  });
});

describe("suggest", () => {
  it("makes one query and reads no whole-archive pass", async () => {
    reset();
    const result = await suggest("cafe", counting);
    expect(result.items.map((item) => item.label)).toEqual(["Café Mélange"]);
    expect(count()).toBe(1);
  });
});

// HSA-526: the admin top bar's box finds every record, private ones too, and opens its admin page.
describe("adminSearch", () => {
  it("finds records of each kind by any name, grouped by kind, each opening its admin page", async () => {
    const groups = await adminSearch("cafe blend", db);
    expect(groups.map((group) => group.heading)).toEqual(["Songs"]);
    expect(groups[0].items).toEqual([{ label: "Café Mélange", detail: "Also: Cafe Blend", href: expect.stringMatching(/^\/admin\/works\/\d+$/) }]);
    const people = await adminSearch("ana", db);
    expect(people.find((group) => group.heading === "People")?.items.map((item) => item.label)).toEqual(["Ana Núñez"]);
  });

  it("finds private records, which the public search never shows", async () => {
    expect((await adminSearch("secret sam", db)).flatMap((group) => group.items.map((item) => item.label))).toEqual(["Secret Sam"]);
    expect((await adminSearch("hiddn waltz", db))[0].items[0].label).toBe("Hidden Waltz");
  });

  it("finds every show of a typed date, the private one too, each opening its admin page", async () => {
    const groups = await adminSearch("2/4/80", db);
    expect(groups.map((group) => group.heading)).toEqual(["Shows"]);
    expect(groups[0].items.map((item) => item.href)).toEqual([ids.took, ids.canceled, ids.secretShow].map((id) => `/admin/shows/${id}`));
  });

  it("finds nothing for a blank text", async () => {
    expect(await adminSearch("  ", db)).toEqual([]);
  });
});
