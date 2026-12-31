import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listPublicPlaces } from "@/lib/data/public/place-list";
import { getPrisma } from "@/lib/db";
import { parseQuery } from "@/lib/lists/query";
import { placeListParamsSchema } from "@/lib/validation/place-list";
import { query } from "../support/auth-fixtures";
import { resetDatabase } from "../support/reset-database";
import { listValue, entity, row } from "../support/show-builder";
import { place, seedPublicPlaces, show, type PublicPlaceFixture } from "../support/public-place-seed";

// The place list's four pills (HSA-673): Country, State, Town, and Band or player. Invented data only.

const db = getPrisma();
let fixture: PublicPlaceFixture;
let far: { country: string; region: string; town: string; venue: string };

const list = (params: Record<string, string>) => listPublicPlaces(parseQuery(placeListParamsSchema, params), db);
const venues = async (params: Record<string, string>) => (await list(params)).rows.map((one) => one.slug).sort();

beforeAll(async () => {
  await resetDatabase(db);
  fixture = await seedPublicPlaces();
  const kind = async (name: string) => listValue("place_kinds", "name", name);
  const tag = fixture.tag;
  far = { country: `farland-${tag}`, region: `far-region-${tag}`, town: `far-town-${tag}`, venue: `far-hall-${tag}` };
  const country = await place(await kind("country"), null, far.country, [`Farland ${tag}`]);
  const region = await place(await kind("region"), country.id, far.region, [`Far Region ${tag}`]);
  const town = await place(await kind("city"), region.id, far.town, [`Far Town ${tag}`]);
  const venue = await place(await kind("hall"), town.id, far.venue, [`Far Hall ${tag}`]);
  // A band at two shows: one at the far hall, one at the club. Two more shows at the far hall have no band.
  const band = await entity("BAND");
  await row("bands", ["id", "name", "slug", "isHunterBand"], [band, `Roving Band ${tag}`, `roving-band-${tag}`, true]);
  const banded = [await show(`1990-01-01-far-${tag}`, 1990, 1, { placeId: venue.id }), await show(`1991-02-01-club-${tag}`, 1991, 2, { placeId: (await db.place.findFirstOrThrow({ where: { slug: fixture.slugs.club } })).id })];
  for (const id of banded) await query(`UPDATE shows SET "bandId" = $1 WHERE id = $2`, [band, id]);
  await show(`1992-01-01-far-${tag}`, 1992, 1, { placeId: venue.id });
  await show(`1993-01-01-far-${tag}`, 1993, 1, { placeId: venue.id });
  // A second band, with one show at the club only: it never played in Farland.
  const home = await entity("BAND");
  await row("bands", ["id", "name", "slug", "isHunterBand"], [home, `Home Band ${tag}`, `home-band-${tag}`, true]);
  const club = (await db.place.findFirstOrThrow({ where: { slug: fixture.slugs.club } })).id;
  await query(`UPDATE shows SET "bandId" = $1 WHERE id = $2`, [home, await show(`1994-01-01-club-${tag}`, 1994, 1, { placeId: club })]);
});

afterAll(async () => {
  await db.$disconnect();
});

describe("the place list's pills (HSA-673)", () => {
  it("lists every venue with a show, and narrows to a country, a state or a town", async () => {
    expect(await venues({})).toEqual([fixture.slugs.club, far.venue, fixture.slugs.hall].sort());
    expect(await venues({ country: far.country })).toEqual([far.venue]);
    expect(await venues({ state: fixture.slugs.region })).toEqual([fixture.slugs.club, fixture.slugs.hall].sort());
    expect(await venues({ town: far.town })).toEqual([far.venue]);
    // Two picks that share no venue leave none.
    expect(await venues({ country: far.country, town: fixture.slugs.city })).toEqual([]);
  });

  it("offers only the names with a show, and tells apart only those", async () => {
    // A person of the band's name, with a page of its own (page text) and no show.
    const person = await entity("PERSON");
    await row("people", ["id", "key", "name", "slug"], [person, `roving-person-${fixture.tag}`, `Roving Band ${fixture.tag}`, `roving-person-${fixture.tag}`]);
    await query(`UPDATE entities SET "pageText" = 'Invented text.' WHERE id = $1`, [person]);
    const labels = (await list({})).names.with.map((name) => name.label);
    expect(labels).toContain(`Roving Band ${fixture.tag}`);
    expect(labels.filter((label) => label.startsWith(`Roving Band ${fixture.tag}`))).toHaveLength(1);
  });

  it("reads a value that is not a name of the pill as no filter", async () => {
    const all = await venues({});
    expect(await venues({ country: "nowhere" })).toEqual(all);
    expect(await venues({ town: fixture.slugs.hall })).toEqual(all);
    expect(await venues({ with: `roving-band-${fixture.tag}` })).toEqual(all);
  });

  it("gives the names to pick from, each following the other pills", async () => {
    const { names } = await list({});
    expect(names.country.map((one) => one.value).sort()).toEqual([far.country, fixture.slugs.country].sort());
    expect(names.town.map((one) => one.value).sort()).toEqual([far.town, fixture.slugs.city].sort());
    expect((await list({ country: far.country })).names.town.map((one) => one.value)).toEqual([far.town]);
    // The country pill itself still offers every country.
    expect((await list({ country: far.country })).names.country).toHaveLength(2);
    expect(names.with).toEqual([
      { value: `band:home-band-${fixture.tag}`, label: `Home Band ${fixture.tag}`, group: "Bands", count: 1 },
      { value: `band:roving-band-${fixture.tag}`, label: `Roving Band ${fixture.tag}`, group: "Bands", count: 2 },
    ]);
  });

  it("keeps a pick that a second pick leaves no venue: the list is empty, and the name stays in its pill", async () => {
    // The home band never played in Farland: no venue, not the band's venues in every country.
    const none = await list({ country: far.country, with: `band:home-band-${fixture.tag}` });
    expect(none.rows).toEqual([]);
    expect(none.names.country.find((one) => one.value === far.country)).toMatchObject({ count: 0 });
    expect(none.names.with.find((one) => one.value === `band:home-band-${fixture.tag}`)).toMatchObject({ count: 0 });
    // The same in the other order of the pills: a town of the far region with a state elsewhere.
    expect(await venues({ state: fixture.slugs.region, town: far.town })).toEqual([]);
  });

  it("gives each name the count of venues it leaves, which follows the other pills, Band or player too", async () => {
    const counts = (names: { value: string; count?: number }[]) => Object.fromEntries(names.map((one) => [one.value, one.count]));
    expect(counts((await list({})).names.country)).toEqual({ [far.country]: 1, [fixture.slugs.country]: 2 });
    // With the roving band picked, each country has one of its venues.
    expect(counts((await list({ with: `band:roving-band-${fixture.tag}` })).names.country)).toEqual({ [far.country]: 1, [fixture.slugs.country]: 1 });
    // With Farland picked, the roving band has one venue there, and the home band none, so it is not offered.
    expect(counts((await list({ country: far.country })).names.with)).toEqual({ [`band:roving-band-${fixture.tag}`]: 1 });
  });

  it("with a band picked, counts only the band's shows at each venue, with their first and last", async () => {
    const picked = await list({ with: `band:roving-band-${fixture.tag}` });
    const of = (slug: string) => picked.rows.find((one) => one.slug === slug);
    expect(picked.rows.map((one) => one.slug).sort()).toEqual([fixture.slugs.club, far.venue].sort());
    expect(of(far.venue)).toMatchObject({ shows: 1, first: { slug: `1990-01-01-far-${fixture.tag}` }, last: { slug: `1990-01-01-far-${fixture.tag}` } });
    expect(of(fixture.slugs.club)?.shows).toBe(1);
    // With no pick, the far hall has its three shows.
    expect((await list({})).rows.find((one) => one.slug === far.venue)?.shows).toBe(3);
  });

  it("gives the header the venues, towns and countries listed, so a pick narrows them too", async () => {
    expect((await list({})).totals).toEqual({ venues: 3, towns: 2, countries: 2 });
    expect((await list({ country: far.country })).totals).toEqual({ venues: 1, towns: 1, countries: 1 });
  });

  // Two towns of one name in two regions, as Portland, OR and Portland, ME.
  describe("two towns of one name", () => {
    beforeAll(async () => {
      const [city, hall] = [await listValue("place_kinds", "name", "city"), await listValue("place_kinds", "name", "hall")];
      const regions = [await db.place.findFirstOrThrow({ where: { slug: far.region } }), await db.place.findFirstOrThrow({ where: { slug: fixture.slugs.region } })];
      for (const [i, region] of regions.entries()) {
        const town = await place(city, region.id, `twin-town-${i}-${fixture.tag}`, [`Twin Town ${fixture.tag}`]);
        const venue = await place(hall, town.id, `twin-hall-${i}-${fixture.tag}`, [`Twin Hall ${i} ${fixture.tag}`]);
        await show(`1995-0${i + 1}-01-twin-${fixture.tag}`, 1995, i + 1, { placeId: venue.id });
      }
    });

    it("tells them apart in the Town pill by the region each is in", async () => {
      const twins = (await list({})).names.town.filter((one) => one.value.startsWith("twin-town-"));
      expect(twins.map((one) => [one.value, one.label]).sort()).toEqual([
        [`twin-town-0-${fixture.tag}`, `Twin Town ${fixture.tag}, Far Region ${fixture.tag}`],
        [`twin-town-1-${fixture.tag}`, `Twin Town ${fixture.tag}, ${fixture.names.region}`],
      ]);
      // A town with a name of its own keeps the name alone.
      expect((await list({})).names.town.find((one) => one.value === far.town)?.label).toBe(`Far Town ${fixture.tag}`);
    });
  });
});
