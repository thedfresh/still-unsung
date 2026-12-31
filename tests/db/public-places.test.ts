import { beforeEach, describe, expect, it } from "vitest";
import { getPublicPlacePage } from "@/lib/data/public/place";
import { getPrisma } from "@/lib/db";
import { placeJsonLd } from "@/lib/json-ld";
import { publicDate } from "@/lib/data/wording";
import { queryCounter } from "../support/query-counter";
import { resetDatabase } from "../support/reset-database";
import { seedPublicPlaces, type PublicPlaceFixture } from "../support/public-place-seed";

const db = getPrisma();

/**
 * The queries of one place page with every show as a timeline card (HSA-316, HSA-676), outside a
 * request, so the place tree is read more than once: 13 before the shows, then the cards' fixed
 * set of reads with their setlists (`getTimelineCards`) and the shows' filter flags (`flagsOfShowIds`).
 */
const PLACE_PAGE_QUERIES = 32;

let fixture: PublicPlaceFixture;

beforeEach(async () => {
  await resetDatabase(db);
  fixture = await seedPublicPlaces();
});


async function pageOf(slug: string) {
  const place = await getPublicPlacePage(slug, db);
  expect(place).not.toBeNull();
  return place!;
}

describe("the place tree: one counting rule at each level (item 80, HSA-185)", () => {
  it("counts a venue's counted shows, and a town, region and country the shows inside them", async () => {
    // The hall: five shows, the studio date too (item 224). A spurious show and a private show do not count.
    expect((await pageOf(fixture.slugs.hall)).totalShows).toBe(5);
    expect((await pageOf(fixture.slugs.club)).totalShows).toBe(1);
    // The city: 5 + 1 at its venues, 1 at the city. The show at a private venue counts nowhere (HSA-269).
    const city = await pageOf(fixture.slugs.city);
    expect(city.totalShows).toBe(7);
    expect(city.directShows).toBe(1);
    expect((await pageOf(fixture.slugs.region)).totalShows).toBe(7);
    expect((await pageOf(fixture.slugs.country)).totalShows).toBe(7);
  });

  it("lists the studio date, marked by its type, and counts it in the totals (items 189, 224)", async () => {
    const hall = await pageOf(fixture.slugs.hall);
    expect(hall.totalShows).toBe(5);
    expect(hall.shows.rows).toHaveLength(5);
    const studio = hall.shows.rows.find((card) => card.slug === `1982-01-01-place-studio-${fixture.tag}`);
    expect(studio?.kind).toBe(`studio ${fixture.tag}`);
    // First and last include it too.
    expect(hall.last?.slug).toBe(`1982-01-01-place-studio-${fixture.tag}`);
    const city = await pageOf(fixture.slugs.city);
    expect(city.totalShows).toBe(7);
    expect(city.shows.rows).toHaveLength(7);
  });

  it("gives the chain from the outermost place to the nearest", async () => {
    const hall = await pageOf(fixture.slugs.hall);
    expect(hall.chain.map((one) => one.name)).toEqual([fixture.names.country, fixture.names.region, fixture.names.city]);
    expect(hall.isVenue).toBe(true);
    expect((await pageOf(fixture.slugs.city)).isVenue).toBe(false);
  });
});

describe("a place's names in order, with use derived from the shows (item 81)", () => {
  it("gives each name's count, first and last year; a show with no name of its own uses the main name, here the latest", async () => {
    const hall = await pageOf(fixture.slugs.hall);
    const [old, current] = hall.names;
    expect([old.name, old.main, old.shows]).toEqual([fixture.names.hallOld, false, 2]);
    expect([old.firstYear, old.lastYear]).toEqual([1977, 1977]);
    expect([current.name, current.main, current.shows]).toEqual([fixture.names.hallNew, true, 3]);
    // The studio date of 1982 has no name of its own, so it uses the main name too.
    expect([current.firstYear, current.lastYear]).toEqual([1979, 1982]);
    expect([hall.firstYear, hall.lastYear]).toEqual([1977, 1982]);
  });

  it("gives the date range of the place and a public note on a name, never a private one", async () => {
    const hall = await pageOf(fixture.slugs.hall);
    expect(publicDate(hall.first!.date).text).toBe("January 1, 1977");
    expect(publicDate(hall.last!.date).text).toBe("January 1, 1982");
    expect(hall.names[1].notes.map((item) => item.body)).toEqual([`The hall was sold in 1978 ${fixture.tag}`]);
    expect(hall.names[0].notes).toEqual([]);
    expect(hall.notes.map((item) => item.body)).toEqual([`Public place note ${fixture.tag}`]);
  });
});

describe("a town page in the round 3 style", () => {
  it("lists both venues of an invented town, and every show at them and at the town, as lines", async () => {
    const city = await pageOf(fixture.slugs.city);
    expect(city.children.map((one) => one.name).sort()).toEqual([fixture.names.club, fixture.names.hallNew].sort());
    expect(city.children.find((one) => one.slug === fixture.slugs.hall)?.shows).toBe(5);
    expect(city.shows.rows.map((card) => card.slug)).toEqual([
      fixture.showSlugs.hallOld1,
      fixture.showSlugs.hallOld2,
      fixture.showSlugs.club,
      fixture.showSlugs.hallNew,
      fixture.showSlugs.hallDefault,
      `1982-01-01-place-studio-${fixture.tag}`,
      fixture.showSlugs.city,
    ]);
    // Each row is a timeline card (HSA-676): its venue line names the venue, and it knows the place it was at.
    const club = city.shows.rows.find((card) => card.slug === fixture.showSlugs.club)!;
    expect(club.placeLine.map((part) => part.name)).toEqual([fixture.names.club, fixture.names.city, fixture.names.region]);
    expect(club.placeId).not.toBe(city.id);
    expect(city.shows.flags).toHaveLength(city.shows.rows.length);
  });

  it("gives the town and region line under the name, nearest first, with no country next to a region", async () => {
    expect((await pageOf(fixture.slugs.hall)).line.map((part) => part.name)).toEqual([fixture.names.city, fixture.names.region]);
    expect((await pageOf(fixture.slugs.city)).line.map((part) => part.name)).toEqual([fixture.names.region]);
    expect((await pageOf(fixture.slugs.country)).line).toEqual([]);
  });

  it("reads a fixed number of queries, whatever the number of shows", async () => {
    const counter = queryCounter();
    try {
      await getPublicPlacePage(fixture.slugs.club, counter.client);
      const one = counter.count();
      counter.reset();
      await getPublicPlacePage(fixture.slugs.city, counter.client);
      expect(counter.count()).toBe(one);
      expect(one).toBe(PLACE_PAGE_QUERIES);
    } finally {
      await counter.client.$disconnect();
    }
  });
});

describe("what else a place page holds", () => {
  it("gives 'written about in' from public sources and outside links from verified IDs", async () => {
    const hall = await pageOf(fixture.slugs.hall);
    expect(hall.writtenAbout.map((item) => item.title)).toEqual([`Hall History ${fixture.tag}`]);
    expect(hall.links).toEqual([{ label: `Place Wiki ${fixture.tag}`, url: `https://example.test/place/hall-${fixture.tag}`, identifies: true, forReading: false }]);
    expect(placeJsonLd(hall, "https://example.test/x")).toMatchObject({
      "@type": "MusicVenue",
      containedInPlace: { name: fixture.names.city },
      sameAs: [`https://example.test/place/hall-${fixture.tag}`],
    });
    expect(placeJsonLd(await pageOf(fixture.slugs.city), "https://example.test/x")).toMatchObject({ "@type": "Place" });
  });
});
