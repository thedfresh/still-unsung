import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/show-picks/route";
import { getPublicPlacePage, getPublicPlaceShows } from "@/lib/data/public/place";
import { recordFilters } from "@/lib/data/public/record-shows";
import { showPickOptions } from "@/lib/data/public/show-list-picks";
import { getPrisma } from "@/lib/db";
import type { SearchParams } from "@/lib/lists/query";
import type { FixedRecord, PickKey } from "@/lib/shows/link-filters";
import { barQuery, filteredShows, placeBar, songBar } from "@/lib/shows/record-bars";
import { getPublicWorkPage } from "@/lib/data/public/work";
import { getPublicSongPerformances } from "@/lib/data/public/work-performances";
import { seedSongWithManyRows } from "../support/public-song-seed";
import { seedPublicPlaces, place, show, type PublicPlaceFixture } from "../support/public-place-seed";
import { resetDatabase } from "../support/reset-database";
import { listValue } from "../support/show-builder";

// The filter row of a town's page (HSA-676): the page's own shows that pass a venue, a band or a
// song, the counts in its pickers, and the venues inside it. Invented places.

// `connection()` needs a request of Next.js.
vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), connection: async () => {} }));

const db = getPrisma();
let fixture: PublicPlaceFixture;
let campus: string;

beforeEach(async () => {
  await resetDatabase(db);
  fixture = await seedPublicPlaces();
  // A campus with no show of its own, and two rooms with one show each.
  const city = await db.place.findFirstOrThrow({ where: { slug: fixture.slugs.city } });
  campus = `test-campus-${fixture.tag}`;
  const hallKind = await listValue("place_kinds", "name", "hall");
  const grounds = await place(await listValue("place_kinds", "name", "campus"), city.id, campus, [`Test Campus ${fixture.tag}`]);
  for (const [i, name] of ["East Room", "West Room"].entries()) {
    const room = await place(hallKind, grounds.id, `room-${i}-${fixture.tag}`, [`${name} ${fixture.tag}`]);
    await show(`199${i}-01-01-room-${fixture.tag}`, 1990 + i, 1, { placeId: room.id });
  }
});

const cityPage = async () => (await getPublicPlacePage(fixture.slugs.city, db))!;
const record = (): FixedRecord => ({ kind: "Place", slug: fixture.slugs.city });

/** The shows a town's page lists under an address's query. */
async function shownWith(params: SearchParams) {
  const page = await cityPage();
  const { list, filters } = await getPublicPlaceShows(page, params, db);
  return { page, links: filters!.links, ids: filteredShows<{ id: number }>(list.shows, filters).rows.map((row) => row.id) };
}

/** The names a town's picker offers under an address's query. */
const optionsWith = async (key: PickKey, params: SearchParams = {}) => showPickOptions(key, barQuery(placeBar(await cityPage(), "dates")!, params), db, record());

describe("the venues of a town", () => {
  it("lists a building once with the shows of its rooms, and the picker lists the same venues with the same counts", async () => {
    const page = await cityPage();
    expect(page.venues.find((venue) => venue.slug === campus)?.shows).toBe(2);
    expect(page.venues.some((venue) => venue.slug?.startsWith("room-"))).toBe(false);
    const names = (await optionsWith("place")).map((one) => [one.value, one.label, one.count]);
    expect(names.sort()).toEqual(page.venues.map((venue) => [venue.slug, venue.name, venue.shows]).sort());
  });

  it("never lists a town, on the page of its country", async () => {
    const country = (await getPublicPlacePage(fixture.slugs.country, db))!;
    expect(country.venues.map((venue) => venue.slug).sort()).toEqual([campus, fixture.slugs.club, fixture.slugs.hall].sort());
  });

  it("tells two venues of one name apart", async () => {
    const region = await db.place.findFirstOrThrow({ where: { slug: fixture.slugs.region } });
    const other = await place(await listValue("place_kinds", "name", "city"), region.id, `other-city-${fixture.tag}`, [`Other City ${fixture.tag}`]);
    const twin = await place(await listValue("place_kinds", "name", "hall"), other.id, `twin-club-${fixture.tag}`, [fixture.names.club]);
    await show(`1992-01-01-twin-${fixture.tag}`, 1992, 1, { placeId: twin.id });
    const page = (await getPublicPlacePage(fixture.slugs.region, db))!;
    const names = page.venues.filter((venue) => venue.name.startsWith(fixture.names.club)).map((venue) => venue.name);
    expect(names).toHaveLength(2);
    expect(new Set(names).size).toBe(2);
  });
});

describe("a town's shows under its filter row", () => {
  it("are what each picker's count says, and the header keeps the town's total", async () => {
    for (const key of ["place", "who", "song"] as const) {
      const names = await optionsWith(key);
      for (const { value, count } of names) {
        const { ids, page } = await shownWith({ [key]: value });
        expect(ids, `${key}=${value}`).toHaveLength(count);
        expect(page.totalShows).toBe(9);
      }
    }
  });

  it("two filters combine, in the page and in the counts", async () => {
    const { club, hall } = fixture.slugs;
    expect((await optionsWith("place", { date: "1978" })).map((one) => [one.value, one.count])).toEqual([[club, 1]]);
    expect((await optionsWith("place", { place: hall, date: "1978" })).find((one) => one.value === hall)?.count).toBe(0);
  });

  it("an unknown name and a venue outside the town find no show", async () => {
    for (const params of [{ place: "no-such-place" }, { who: "band:no-such-band" }, { who: "constructor" }, { song: "__proto__" }]) {
      const { ids, links } = await shownWith(params);
      expect(ids, JSON.stringify(params)).toEqual([]);
      expect(links.picks[0].found).toBe(0);
    }
    const region = await db.place.findFirstOrThrow({ where: { slug: fixture.slugs.region } });
    const outside = await place(await listValue("place_kinds", "name", "hall"), region.id, `outside-${fixture.tag}`, [`Outside ${fixture.tag}`]);
    await show(`1993-01-01-outside-${fixture.tag}`, 1993, 1, { placeId: outside.id });
    expect((await shownWith({ place: `outside-${fixture.tag}` })).ids).toEqual([]);
  });
});

describe("a song's shows under its filter row (HSA-677)", () => {
  /** The song's page under an address's query: the shows it lists, and the names of a picker. */
  async function songPage(slug: string) {
    const work = (await getPublicWorkPage(slug, db))!;
    const { plays, list } = await getPublicSongPerformances(work, {}, db);
    if (list.kind !== "dates") throw new Error(`a list of dates, not ${list.kind}`);
    const { shows } = list;
    const bar = songBar({ slug, rows: 7 }, "dates")!;
    return {
      plays,
      shown: async (params: SearchParams) => filteredShows(shows, await recordFilters(bar, params, db)).rows.map((row) => row.id),
      options: (key: PickKey) => showPickOptions(key, barQuery(bar, {}), db, { kind: "Work", slug }),
    };
  }

  it("each picker counts the rows the page then shows, a fragment and a quote too; the song's own count leaves them out", async () => {
    const song = await seedSongWithManyRows(fixture.tag);
    const { plays, shown, options } = await songPage(song.slug);
    // One row for each show: the show with a play and a fragment has the counted row.
    expect(plays.rows.map((row) => row.kind)).toEqual(["played", "played", "fragment", "played", "quote", "played", "played"]);
    expect(plays.total).toBe(5);
    expect((await options("who")).map((one) => [one.value, one.count])).toEqual([[song.band, 4]]);
    expect((await options("place")).map((one) => [one.value, one.count])).toEqual([[song.place, 4]]);
    for (const key of ["who", "place"] as const) {
      for (const { value, count } of await options(key)) expect(await shown({ [key]: value }), `${key}=${value}`).toHaveLength(count);
    }
  });

  it("the pickers are not empty for a song that was only heard", async () => {
    const song = await seedSongWithManyRows(fixture.tag);
    const work = await db.work.findFirstOrThrow({ where: { slug: song.slug } });
    await db.segment.updateMany({ where: { workId: work.id }, data: { extent: "FRAGMENT" } });
    const { plays, options } = await songPage(song.slug);
    expect([plays.total, plays.rows.length]).toEqual([0, 7]);
    expect((await options("who")).map((one) => one.count)).toEqual([4]);
    expect((await options("place")).map((one) => one.count)).toEqual([4]);
  });
});

describe("the pickers' address with a record", () => {
  const ask = (search: string) => GET(new Request(`https://example.test/api/show-picks?${search}`));

  it("gives no name for an unknown record, and an error for text that names none", async () => {
    expect(await (await ask("pick=place&record=place:no-such-place")).json()).toEqual([]);
    // A song page names its song as its address does (HSA-677).
    expect(await (await ask("pick=place&record=song:no-such-song")).json()).toEqual([]);
    for (const text of ["work:x", "constructor", "place:"]) expect((await ask(`pick=who&record=${text}`)).status, text).toBe(400);
  });
});
