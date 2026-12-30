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
    expect(names.with).toEqual([{ value: `band:roving-band-${fixture.tag}`, label: `Roving Band ${fixture.tag}`, group: "Bands" }]);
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
});
