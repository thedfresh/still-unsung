import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { getShowCards, listPublicShowYears, listPublicShows } from "@/lib/data/public/show-list";
import { filterShows } from "@/lib/data/shows/public-list";
import type { BandGroup } from "@/lib/band-group";
import { getPrisma } from "@/lib/db";
import { PLAIN_SHOW_LIST } from "@/lib/shows/show-list";
import type { ShowListQuery } from "@/lib/validation/show-list";
import { resetDatabase } from "../support/reset-database";
import { seedShowList, type ShowListFixture } from "../support/public-show-list-seed";

const db = getPrisma();

let queries = 0;
const counting = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL as string }),
  log: [{ emit: "event", level: "query" }],
});
counting.$on("query", () => {
  queries += 1;
});

let fixture: ShowListFixture;

beforeEach(async () => {
  await resetDatabase(db);
  fixture = await seedShowList({ year: 1977 });
});

afterAll(async () => {
  await counting.$disconnect();
});

const list = (query: Partial<ShowListQuery> = {}) => listPublicShows({ ...PLAIN_SHOW_LIST, ...query }, db);
const slugsOf = async (query: Partial<ShowListQuery> = {}) => (await list(query)).cards.map((card) => card.slug);
const shows = (...numbers: (1 | 2 | 3 | 4 | 5 | 6 | 7)[]) => numbers.map((n) => fixture.shows[n]);

describe("the show list", () => {
  it("lists the counted public shows in date order, a year-only date first", async () => {
    const result = await list();
    expect(result.total).toBe(5);
    expect(result.cards.map((card) => card.slug)).toEqual(shows(1, 2, 3, 4, 5));
    expect(result.pages).toBe(1);
  });

  it("gives each show its compact setlist: once per run, fragments apart, private titles hidden", async () => {
    const card = (await list()).cards.find((one) => one.slug === fixture.shows[2]);
    expect(card?.placeName).toBe(fixture.names.hall);
    expect(card?.placeSlug).toBe(fixture.slugs.hall);
    expect(card?.band).toEqual({ name: fixture.names.bandA, slug: fixture.slugs.bandA });
    expect(card?.setlist.sets[0]?.songs.map((song) => [song.title, song.joinsNext])).toEqual([
      [fixture.names.alpha, true],
      [fixture.names.beta, false],
      ["Title not public", false],
    ]);
    expect(card?.setlist.sets[0]?.songs[0]?.href).toBe(`/songs/${fixture.slugs.alpha}`);
    expect(card?.setlist.fragments).toEqual([{ title: fixture.names.gamma, aborted: false }]);
  });

  it("never returns a private show, band, work, segment or the old-site data", async () => {
    const text = JSON.stringify(await list({ all: true }));
    for (const secret of fixture.secret) expect(text, secret).not.toContain(secret);
    expect(text).not.toContain(fixture.shows[7]);
  });

  it("adds the shows that do not count on request, with their status", async () => {
    const result = await list({ all: true });
    expect(result.total).toBe(6);
    expect(result.cards.find((card) => card.slug === fixture.shows[6])?.statusWords).toBe("Canceled");
  });

  it("filters by band chips; each chip counts what it lists (A2.2)", async () => {
    const result = await list();
    expect(result.allBands).toBe(5);
    expect(result.chips).toEqual([
      { value: fixture.slugs.bandA, label: fixture.names.bandA, count: 2, chosen: false },
      { value: fixture.slugs.bandB, label: fixture.names.bandB, count: 2, chosen: false },
      { value: "sat-in", label: "Bands he sat in with", count: 1, chosen: false },
    ]);
    expect(await slugsOf({ band: [fixture.slugs.bandA] })).toEqual(shows(2, 5));
    expect(await slugsOf({ band: [fixture.slugs.bandA, "sat-in"] })).toEqual(shows(2, 4, 5));
    // A chip's count follows the other filters.
    const inMay = await list({ date: "1977-05" });
    expect(inMay.chips.map((chip) => chip.count)).toEqual([0, 1, 1]);
  });

  it("filters by band group: every band in the group, as billed or in a set (design 2.12, Q9a)", async () => {
    const all = { all: false, date: null, onDay: null, placeIds: null, workIds: null, who: null } as const;
    const slugsIn = async (groups: BandGroup[]) => {
      const { shows } = await filterShows(db, { ...all, bands: { ids: [], groups } });
      return shows.map((show) => show.slug);
    };
    // The fixture's bands have no special slug: Hunter's are Ad Hoc, the other is Guest Appearances.
    expect(await slugsIn(["guest-appearances"])).toEqual(await slugsOf({ band: ["sat-in"] }));
    expect(await slugsIn(["ad-hoc"])).toEqual(await slugsOf({ band: [fixture.slugs.bandA, fixture.slugs.bandB] }));
    expect(await slugsIn(["roadhog", "comfort"])).toEqual([]);
    expect(await slugsIn(["ad-hoc", "guest-appearances"])).toEqual(shows(1, 2, 3, 4, 5));
  });

  it("filters by date, month, year, range and day of the year (A2.3, A2.7)", async () => {
    expect(await slugsOf({ date: "1977" })).toEqual(shows(1, 2, 3, 4, 5));
    expect(await slugsOf({ date: "1977-05" })).toEqual(shows(3, 4));
    expect(await slugsOf({ date: "1977-03-01" })).toEqual(shows(2));
    expect(await slugsOf({ date: "1977-03--1977-05" })).toEqual(shows(2, 3, 4));
    expect(await slugsOf({ date: "1978" })).toEqual([]);
    expect(await slugsOf({ date: "1977-99" })).toEqual([]);
    expect(await slugsOf({ on: fixture.on })).toEqual(shows(3));
  });

  it("filters by place, with every place inside it (A2.4)", async () => {
    const result = await list({ place: fixture.names.testville });
    expect(result.cards.map((card) => card.slug)).toEqual(shows(2, 4, 5));
    expect(result.matches).toEqual([{ kind: "place", name: fixture.names.testville, href: `/places/testville-${fixture.tag}` }]);
    expect(await slugsOf({ place: `club ${fixture.tag}` })).toEqual(shows(3));
  });

  it("filters by band or person, as a member or a guest (A2.5)", async () => {
    expect(await slugsOf({ who: fixture.names.jane })).toEqual(shows(2, 5));
    expect(await slugsOf({ who: fixture.names.jane, all: true })).toEqual(shows(2, 5, 6));
    expect(await slugsOf({ who: fixture.names.gus })).toEqual(shows(4));
    expect(await slugsOf({ who: `homeband ${fixture.tag}` })).toEqual(shows(2, 5));
    const none = await list({ who: "nobody at all by this name" });
    expect(none.total).toBe(0);
    expect(none.unmatched).toEqual(["who"]);
  });

  it("filters by song, by title or shown other name; a fragment is not a play (A2.6)", async () => {
    expect(await slugsOf({ song: fixture.names.alpha })).toEqual(shows(2, 4));
    const byName = await list({ song: fixture.names.otherAlpha });
    expect(byName.cards.map((card) => card.slug)).toEqual(shows(2, 4));
    expect(byName.matches).toEqual([{ kind: "song", name: fixture.names.alpha, href: `/songs/${fixture.slugs.alpha}` }]);
    expect(await slugsOf({ song: fixture.names.gamma })).toEqual([]);
    expect((await list({ song: "no song by this name" })).unmatched).toEqual(["song"]);
  });

  it("never matches a private spelling or a hidden other name (item 142, HSA-269)", async () => {
    // A match would tell which work a private spelling belongs to.
    for (const text of [fixture.matchSpelling, fixture.hiddenName, fixture.matchSpelling.toLowerCase()]) {
      const result = await list({ song: text });
      expect(result.cards, text).toEqual([]);
      expect(result.matches, text).toEqual([]);
      expect(result.unmatched, text).toEqual(["song"]);
    }
  });

  it("combines filters", async () => {
    expect(await slugsOf({ song: fixture.names.alpha, place: fixture.names.testville, band: ["sat-in"] })).toEqual(shows(4));
  });

  it("runs a fixed number of queries with every filter set", async () => {
    queries = 0;
    await listPublicShows({ ...PLAIN_SHOW_LIST, date: "1977", song: "alpha", place: "test", who: "test", band: [fixture.slugs.bandA] }, counting);
    // Two more than before HSA-292: the song filter's shows (`showsWithPlays`) and the cards' counting
    // marks (`countedIn`, one query for both rules), less the base shows read once for the people filter too.
    expect(queries).toBeLessThanOrEqual(15);
  });

  it("gives the cards of shows in the order asked, and the years for the sitemap", async () => {
    const all = await list({ all: true });
    const ids = all.cards.map((card) => card.id).reverse();
    expect((await getShowCards(ids, db)).map((card) => card.id)).toEqual(ids);
    expect(await listPublicShowYears(db)).toEqual([1977]);
  });
});
