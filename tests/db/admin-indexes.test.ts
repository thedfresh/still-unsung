import { beforeAll, describe, expect, it } from "vitest";
import { getPrisma } from "@/lib/db";
import { listEntities } from "@/lib/data/entity-lists";
import { indexSteps } from "@/lib/data/index-steps";
import { listShows } from "@/lib/data/shows/list";
import { gridStateOf, shownGridRows } from "@/lib/lists/grid";
import { SHOW_GRID } from "@/lib/shows/index-grid";
import { query } from "../support/auth-fixtures";
import { resetDatabase } from "../support/reset-database";
import { addShow, entity } from "../support/show-builder";

// HSA-502 on invented records: the full-width indexes of the admin. The Shows index opens oldest
// first in the show order, has band chips (the band-group module), year links and a "Recently
// changed" sort; its rows carry the band stripe and tags only for what differs. Every catalogue
// index has the Public filter.

const db = getPrisma();
const shows = { roadhog: 0, noDay: 0, guest: 0 };
const bands = { shown: 0, hidden: 0 };

async function addBand(name: string, slug: string, isHunterBand: boolean, isPublic = true): Promise<number> {
  const id = await entity("BAND", isPublic);
  await query(`INSERT INTO bands (id, name, slug, "isHunterBand", "updatedAt") VALUES ($1, $2, $3, $4, now())`, [id, name, slug, isHunterBand]);
  return id;
}

beforeAll(async () => {
  await resetDatabase(db);
  bands.shown = await addBand("Roadhog", "roadhog", true);
  bands.hidden = await addBand("Invented Hidden Guests", "invented-hidden-guests", false, false);
  // Made out of the show order.
  shows.guest = await addShow({ slug: "1980-02-02", year: 1980, month: 2, day: 2, bandId: bands.hidden });
  shows.noDay = await addShow({ slug: "1980-01", year: 1980, month: 1, isPublic: false });
  shows.roadhog = await addShow({ slug: "1979-05-01", year: 1979, month: 5, day: 1, bandId: bands.shown });
});

const ids = async (...args: Parameters<typeof listShows> extends [unknown, ...infer Rest] ? Rest : never) =>
  (await listShows("", ...args)).rows.map((row) => row.id);

describe("the Shows index (HSA-502)", () => {
  it("opens oldest first, in the show order; newest first is the exact reverse", async () => {
    expect(await ids(db)).toEqual([shows.roadhog, shows.noDay, shows.guest]);
    expect(await ids(db, "newest")).toEqual([shows.guest, shows.noDay, shows.roadhog]);
  });

  it("sorts the most recently changed show first", async () => {
    await query(`UPDATE shows SET "updatedAt" = now() + interval '1 hour' WHERE id = $1`, [shows.noDay]);
    expect((await ids(db, "recent"))[0]).toBe(shows.noDay);
  });

  it("keeps the shows of one band group: a show with no band is Ad Hoc, a band not Hunter's is a guest", async () => {
    expect(await ids(db, "oldest", { group: "roadhog" })).toEqual([shows.roadhog]);
    expect(await ids(db, "oldest", { group: "ad-hoc" })).toEqual([shows.noDay]);
    expect(await ids(db, "oldest", { group: "guest-appearances" })).toEqual([shows.guest]);
    expect(await ids(db, "oldest", { group: "comfort" })).toEqual([]);
  });

  it("keeps the shows of one year, and still offers every year of the other filters", async () => {
    const list = await listShows("", db, "oldest", { year: 1980 });
    expect(list.rows.map((row) => row.id)).toEqual([shows.noDay, shows.guest]);
    expect(list.total).toBe(2);
    expect(list.years).toEqual([1979, 1980]);
    expect((await listShows("", db, "oldest", { group: "roadhog" })).years).toEqual([1979]);
  });

  it("gives each row its band theme and only the tags of what differs", async () => {
    const rows = new Map((await listShows("", db)).rows.map((row) => [row.id, row]));
    expect(rows.get(shows.roadhog)!.theme).toBe("band-roadhog");
    expect(rows.get(shows.guest)!.theme).toBe("band-guest-appearances");
    expect(rows.get(shows.noDay)!.theme).toBe("band-ad-hoc");
    expect(rows.get(shows.noDay)!.tags.map((tag) => tag.word)).toEqual(["day not known", "not public"]);
    expect(rows.get(shows.roadhog)!.tags).toEqual([]);
    expect(rows.get(shows.roadhog)!.segmentCount).toBe(0);
  });

  it("the grid's chips and search keep the same shows as the server's filters (HSA-548)", async () => {
    const { rows } = await listShows("", db);
    const grid = (params: string) => shownGridRows(rows, gridStateOf(new URLSearchParams(params), SHOW_GRID), SHOW_GRID).map((row) => row.id);
    expect(grid("group=roadhog")).toEqual(await ids(db, "oldest", { group: "roadhog" }));
    expect(grid("group=ad-hoc")).toEqual(await ids(db, "oldest", { group: "ad-hoc" }));
    expect(grid("group=guest-appearances")).toEqual(await ids(db, "oldest", { group: "guest-appearances" }));
    expect(grid("year=1980")).toEqual(await ids(db, "oldest", { year: 1980 }));
    expect(grid("notPublic=1")).toEqual(await ids(db, "oldest", { notPublic: true }));
    expect(grid("q=1980-01")).toEqual((await listShows("1980-01", db)).rows.map((row) => row.id));
    expect(grid("sort=newest")).toEqual(await ids(db, "newest"));
    expect(grid("sort=date&dir=desc")).toEqual(await ids(db, "newest"));
  });

  it("a show's previous and next follow the grid's sort and chips (HSA-548)", async () => {
    const steps = (id: number, params: string) => indexSteps(`/admin/shows/${id}`, new URLSearchParams(params), db);
    const newest = await steps(shows.noDay, "sort=date&dir=desc");
    expect([newest.previous?.href, newest.next?.href]).toEqual([`/admin/shows/${shows.guest}?sort=date&dir=desc`, `/admin/shows/${shows.roadhog}?sort=date&dir=desc`]);
    const year = await steps(shows.noDay, "year=1980");
    expect([year.previous, year.next?.href]).toEqual([null, `/admin/shows/${shows.guest}?year=1980`]);
  });

  // Last: it adds a show that the tests above do not expect.
  it("keeps a show that runs into the new year in both years, and offers both year links", async () => {
    const newYear = await addShow({ slug: "1981-12-31", year: 1981, month: 12, day: 31 });
    await query(`UPDATE shows SET "dateEndYear" = 1982, "dateEndMonth" = 1, "dateEndDay" = 1 WHERE id = $1`, [newYear]);
    expect(await ids(db, "oldest", { year: 1981 })).toEqual([newYear]);
    expect(await ids(db, "oldest", { year: 1982 })).toEqual([newYear]);
    expect((await listShows("", db)).years).toEqual([1979, 1980, 1981, 1982]);
  });
});

describe("the Public filter of a catalogue index (HSA-502)", () => {
  it("keeps only the records the public may not see, and marks each row", async () => {
    const all = await listEntities("bands", "", "name", "", db);
    expect(all.rows.map((row) => [row.id, row.hidden])).toEqual([
      [bands.hidden, true],
      [bands.shown, false],
    ]);
    const hidden = await listEntities("bands", "", "name", "", db, true);
    expect(hidden.rows.map((row) => row.id)).toEqual([bands.hidden]);
    expect(hidden.total).toBe(1);
  });
});
