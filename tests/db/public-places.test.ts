import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { getPublicPlacePage, listPublicPlaceAddresses, publicPlaceExists } from "@/lib/data/public/place";
import { listPublicPlaceRoots, listPublicPlaces } from "@/lib/data/public/place-list";
import { getPublicShow } from "@/lib/data/public/show";
import { getPrisma } from "@/lib/db";
import { jsonLdText, placeJsonLd } from "@/lib/json-ld";
import { placeSummary, publicDate } from "@/lib/data/wording";
import { placeListParamsSchema } from "@/lib/validation/place-list";
import { parseQuery } from "@/lib/validation/song-list";
import { query } from "../support/auth-fixtures";
import { resetDatabase } from "../support/reset-database";
import { seedPublicPlaces, type PublicPlaceFixture } from "../support/public-place-seed";

const db = getPrisma();

let queries = 0;
const counting = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL as string }),
  log: [{ emit: "event", level: "query" }],
});
counting.$on("query", () => {
  queries += 1;
});

let fixture: PublicPlaceFixture;

beforeEach(async () => {
  await resetDatabase(db);
  fixture = await seedPublicPlaces();
});

afterAll(async () => {
  await counting.$disconnect();
});

const list = (params: Record<string, string> = {}) => listPublicPlaces(parseQuery(placeListParamsSchema, params), db);

async function pageOf(slug: string, page = 1) {
  const place = await getPublicPlacePage(slug, page, db);
  expect(place).not.toBeNull();
  return place!;
}

describe("the place tree: one counting rule at each level (item 80, HSA-185)", () => {
  it("counts a venue's counted shows, and a town, region and country the shows inside them", async () => {
    // The hall: four counted shows. A spurious show, a studio date and a private show do not count.
    expect((await pageOf(fixture.slugs.hall)).totalShows).toBe(4);
    expect((await pageOf(fixture.slugs.club)).totalShows).toBe(1);
    // The city: 4 + 1 at its venues, 1 at the city. The show at a private venue counts nowhere (HSA-269).
    const city = await pageOf(fixture.slugs.city);
    expect(city.totalShows).toBe(6);
    expect(city.directShows).toBe(1);
    expect((await pageOf(fixture.slugs.region)).totalShows).toBe(6);
    expect((await pageOf(fixture.slugs.country)).totalShows).toBe(6);
  });

  it("lists the places inside a place with their own counts, and leaves out a private place", async () => {
    const city = await pageOf(fixture.slugs.city);
    expect(city.children.map((child) => [child.name, child.shows])).toEqual([
      [fixture.names.club, 1],
      [fixture.names.hallNew, 4],
    ]);
    expect(JSON.stringify(city)).not.toContain(fixture.secret[0]);
    const country = await pageOf(fixture.slugs.country);
    expect(country.children.map((child) => [child.name, child.shows])).toEqual([[fixture.names.region, 6]]);
    expect(country.chain).toEqual([]);
  });

  it("gives the chain from the outermost place to the nearest", async () => {
    const hall = await pageOf(fixture.slugs.hall);
    expect(hall.chain.map((one) => one.name)).toEqual([fixture.names.country, fixture.names.region, fixture.names.city]);
    expect(hall.isVenue).toBe(true);
    expect((await pageOf(fixture.slugs.city)).isVenue).toBe(false);
  });

  it("lists the shows of a town with its public venues' shows, in date order, and names the venue", async () => {
    const city = await pageOf(fixture.slugs.city);
    const slugs = city.shows.rows.map((row) => row.show.slug);
    expect(slugs).toEqual([
      fixture.showSlugs.hallOld1,
      fixture.showSlugs.hallOld2,
      fixture.showSlugs.club,
      fixture.showSlugs.hallNew,
      fixture.showSlugs.hallDefault,
      fixture.showSlugs.city,
    ]);
    expect(city.shows.rows[0].inside).toEqual({ name: fixture.names.hallNew, slug: fixture.slugs.hall });
    // A show at the town itself has no venue line. The show at the private venue is not listed.
    expect(city.shows.rows[5].inside).toBeNull();
    expect(JSON.stringify(city.shows)).not.toContain("hidden");
  });
});

describe("a place's names in order, with use derived from the shows (item 81)", () => {
  it("gives each name's count, first and last show; a show with no name of its own uses the latest", async () => {
    const hall = await pageOf(fixture.slugs.hall);
    const [old, current] = hall.names;
    expect([old.name, old.latest, old.shows]).toEqual([fixture.names.hallOld, false, 2]);
    expect([old.first?.slug, old.last?.slug]).toEqual([fixture.showSlugs.hallOld1, fixture.showSlugs.hallOld2]);
    expect([current.name, current.latest, current.shows]).toEqual([fixture.names.hallNew, true, 2]);
    expect([current.first?.slug, current.last?.slug]).toEqual([fixture.showSlugs.hallNew, fixture.showSlugs.hallDefault]);
  });

  it("gives the date range of the place and a public note on a name, never a private one", async () => {
    const hall = await pageOf(fixture.slugs.hall);
    expect(publicDate(hall.first!.date).text).toBe("January 1, 1977");
    expect(publicDate(hall.last!.date).text).toBe("January 1, 1980");
    expect(hall.names[1].notes.map((item) => item.body)).toEqual([`The hall was sold in 1978 ${fixture.tag}`]);
    expect(hall.names[0].notes).toEqual([]);
    expect(hall.notes.map((item) => item.body)).toEqual([`Public place note ${fixture.tag}`]);
  });

  it("names the place by its latest name", async () => {
    expect((await pageOf(fixture.slugs.hall)).name).toBe(fixture.names.hallNew);
  });
});

describe("what else a place page holds", () => {
  it("gives 'written about in' from public sources and outside links from verified IDs", async () => {
    const hall = await pageOf(fixture.slugs.hall);
    expect(hall.writtenAbout.map((item) => item.title)).toEqual([`Hall History ${fixture.tag}`]);
    expect(hall.links).toEqual([{ label: `Place Wiki ${fixture.tag}`, url: `https://example.test/place/hall-${fixture.tag}`, identifies: true }]);
    expect(placeJsonLd(hall, "https://example.test/x")).toMatchObject({
      "@type": "MusicVenue",
      containedInPlace: { name: fixture.names.city },
      sameAs: [`https://example.test/place/hall-${fixture.tag}`],
    });
    expect(placeJsonLd(await pageOf(fixture.slugs.city), "https://example.test/x")).toMatchObject({ "@type": "Place" });
  });

  it("leaves nothing private in the result", async () => {
    const text = JSON.stringify([await pageOf(fixture.slugs.hall), await pageOf(fixture.slugs.city), await list(), await listPublicPlaceRoots(db)]);
    const ld = jsonLdText(placeJsonLd(await pageOf(fixture.slugs.hall), "https://example.test/x"));
    for (const secret of fixture.secret) {
      expect(text, secret).not.toContain(secret);
      expect(ld, secret).not.toContain(secret);
    }
  });

  it("builds a summary from the data", async () => {
    const hall = await pageOf(fixture.slugs.hall);
    const words = placeSummary({
      name: hall.name,
      kind: hall.kind,
      isVenue: hall.isVenue,
      parent: hall.chain.at(-1)?.name ?? null,
      totalShows: hall.totalShows,
      first: publicDate(hall.first!.date).text,
      last: publicDate(hall.last!.date).text,
    });
    expect(words).toBe(`${hall.name} is a hall in ${fixture.names.city}. The archive records 4 shows at it, from January 1, 1977 to January 1, 1980.`);
  });

  it("returns null for an unknown or private place", async () => {
    expect(await getPublicPlacePage("no-such-place", 1, db)).toBeNull();
    expect(await publicPlaceExists(fixture.slugs.hidden, db)).toBe(false);
    expect(await publicPlaceExists(fixture.slugs.hall, db)).toBe(true);
    const addresses = (await listPublicPlaceAddresses(db)).map((row) => row.slug);
    expect(addresses).not.toContain(fixture.slugs.hidden);
    expect(addresses).toEqual(expect.arrayContaining([fixture.slugs.country, fixture.slugs.region, fixture.slugs.city, fixture.slugs.hall]));
  });

  it("pages the shows list", async () => {
    const page = await pageOf(fixture.slugs.city, 99);
    expect(page.shows.page).toBe(page.shows.pages);
    expect(page.shows.rows).toHaveLength(6);
  });

  it("runs a fixed number of queries", async () => {
    queries = 0;
    await getPublicPlacePage(fixture.slugs.city, 1, counting);
    // One more than before HSA-291: the show index. In a request React keeps it, so a page reads it once.
    // Two more than before HSA-292: the counted shows are read by the counting rule first, then the
    // place tree takes their counts or IDs (the counts at each place, and the shows inside this one).
    expect(queries).toBeLessThanOrEqual(14);
    const first = queries;
    queries = 0;
    await getPublicPlacePage(fixture.slugs.hall, 1, counting);
    expect(queries).toBe(first);
  });
});

describe("the place list (A4.1)", () => {
  it("lists venues with town, region and show count; towns and regions are not rows", async () => {
    const rows = (await list({ q: fixture.tag })).rows;
    expect(rows.map((row) => row.name)).toEqual([fixture.names.club, fixture.names.hallNew]);
    expect(rows[1]).toMatchObject({ shows: 4, town: { name: fixture.names.city, slug: fixture.slugs.city }, region: { name: fixture.names.region } });
    expect(rows[0].shows).toBe(1);
  });

  it("searches every name of a venue, and the names of its town and region", async () => {
    expect((await list({ q: `old hall ${fixture.tag}` })).rows.map((row) => row.name)).toEqual([fixture.names.hallNew]);
    expect((await list({ q: `north region ${fixture.tag}` })).total).toBe(2);
    expect((await list({ q: `nothing-${fixture.tag}` })).total).toBe(0);
  });

  it("sorts by name without the leading article, or by the most shows", async () => {
    // "The Basement Club" sorts under B, before "Grand Hall".
    expect((await list({ q: fixture.tag })).rows.map((row) => row.name)).toEqual([fixture.names.club, fixture.names.hallNew]);
    expect((await list({ q: fixture.tag, sort: "shows" })).rows[0].name).toBe(fixture.names.hallNew);
  });

  it("gives the countries as the top of the tree", async () => {
    const roots = (await listPublicPlaceRoots(db)).filter((root) => root.name.endsWith(fixture.tag));
    expect(roots).toEqual([expect.objectContaining({ name: fixture.names.country, slug: fixture.slugs.country, shows: 6 })]);
  });
});

describe("the show page links to place pages", () => {
  it("gives the slug of a public place, and none for a private place", async () => {
    expect((await getPublicShow(fixture.showSlugs.hallOld1, db))?.placeSlug).toBe(fixture.slugs.hall);
    const [row] = await query<{ slug: string }>(`SELECT s.slug FROM shows s WHERE s."placeId" = (SELECT id FROM places WHERE slug = $1)`, [fixture.slugs.hidden]);
    // The private venue's show has a private place name, so the page shows no place and no link.
    const show = await getPublicShow(row.slug, db);
    expect(show?.placeName).toBeNull();
    await query(`UPDATE entities SET "isPublic" = false WHERE id = (SELECT id FROM places WHERE slug = $1)`, [fixture.slugs.hall]);
    expect((await getPublicShow(fixture.showSlugs.hallOld1, db))?.placeSlug).toBeNull();
  });

  it("gives the place line: the name the show used, then the town and the region, each with its page", async () => {
    const used = await getPublicShow(fixture.showSlugs.hallOld1, db);
    expect(used?.placeLine).toEqual([
      { name: fixture.names.hallOld, slug: fixture.slugs.hall },
      { name: fixture.names.city, slug: fixture.slugs.city },
      { name: fixture.names.region, slug: fixture.slugs.region },
    ]);
    // A show with no name of its own uses the latest name of its place (item 81).
    expect((await getPublicShow(fixture.showSlugs.hallDefault, db))?.placeLine[0]).toEqual({ name: fixture.names.hallNew, slug: fixture.slugs.hall });
  });

  it("skips a private town in the line, and gives no line for a private place", async () => {
    await query(`UPDATE entities SET "isPublic" = false WHERE id = (SELECT id FROM places WHERE slug = $1)`, [fixture.slugs.city]);
    const names = (await getPublicShow(fixture.showSlugs.hallOld1, db))?.placeLine.map((part) => part.name);
    expect(names).toEqual([fixture.names.hallOld, fixture.names.region]);
    await query(`UPDATE entities SET "isPublic" = false WHERE id = (SELECT id FROM places WHERE slug = $1)`, [fixture.slugs.hall]);
    // A show that carries its own public name keeps it, with no link and no chain; one that takes its place's name has no line.
    expect((await getPublicShow(fixture.showSlugs.hallOld1, db))?.placeLine).toEqual([{ name: fixture.names.hallOld, slug: null }]);
    expect((await getPublicShow(fixture.showSlugs.hallDefault, db))?.placeLine).toEqual([]);
  });
});
