import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPrisma } from "@/lib/db";
import { getPublicBandPage } from "@/lib/data/public/band";
import { getPublicPersonPage } from "@/lib/data/public/person";
import { getPublicPlacePage } from "@/lib/data/public/place";
import { foundRecords } from "@/lib/data/public/search-records";
import { bestShows, dateShows, eventShows } from "@/lib/data/public/search-shows";
import { listShowCards } from "@/lib/data/public/show-list";
import { showPickOptions } from "@/lib/data/public/show-list-picks";
import { getPublicWorkPerformances } from "@/lib/data/public/work-performances";
import { FIND_LIMIT, find } from "@/lib/data/search";
import { barHref, linkPills, pickHref } from "@/lib/shows/link-filters";
import { filteredShows } from "@/lib/shows/record-bars";
import { PLAIN_SHOW_LIST } from "@/lib/shows/show-list";
import { listFacts, listFilterOf, NO_BROWSER_FILTER } from "@/lib/shows/show-filters";
import { query } from "../support/auth-fixtures";
import { addRegionAboveTestville, seedShowList, type ShowListFixture } from "../support/public-show-list-seed";
import { queryCounter } from "../support/query-counter";
import { resetDatabase } from "../support/reset-database";
import { addSetlist, addShow, entity, listValue, row } from "../support/show-builder";

// The search results page's data (HSA-678), on invented shows (`seedShowList`): the records found
// with their totals, the best match with its shows, and the shows of an event and of a date.

const db = getPrisma();
const counter = queryCounter();
let fixture: ShowListFixture;
let arenaShow: string;

/** The records, the best match and its shows for a search. */
async function results(text: string, params: Record<string, string> = {}, client = db) {
  const found = await find(text, client);
  const { groups, best } = await foundRecords(found, client);
  const [shows, events, date] = await Promise.all([bestShows(best, text, params, client), eventShows(found.events, client), dateShows(found, client)]);
  return { found, groups, records: groups.flatMap((group) => group.records), best: shows, events, date, slugs: shows?.shows.rows.map((one) => one.slug) ?? [] };
}

const idOf = async (table: "places" | "works" | "bands", slug: string) => (await query<{ id: number }>(`SELECT id FROM ${table} WHERE slug = $1`, [slug]))[0]!.id;

/** The set type of the seed's setlists. */
const seedSetType = async () => (await query<{ id: number }>(`SELECT id FROM set_types WHERE name = $1`, [`set ${fixture.tag}`]))[0]!.id;

async function place(name: string, slug: string, parentId: number | null, kind: string | null = null): Promise<number> {
  const id = await entity("PLACE");
  await row("places", ["id", "parentId", "slug", "placeKindId"], [id, parentId, slug, kind && (await listValue("place_kinds", "name", kind))]);
  await row("place_names", ["id", "placeId", "name", "position"], [await entity("PLACE_NAME"), id, name, 1]);
  return id;
}

beforeAll(async () => {
  await resetDatabase(db);
  fixture = await seedShowList();
  const { tag, year } = fixture;
  await addRegionAboveTestville(fixture);
  await query(`UPDATE places SET "placeKindId" = $1 WHERE slug = $2`, [await listValue("place_kinds", "name", "city"), `testville-${tag}`]);
  // A venue inside Testville whose name holds the town's name, with one show.
  const arena = await place(`${fixture.names.testville} Arena`, `testville-arena-${tag}`, await idOf("places", `testville-${tag}`));
  arenaShow = `${year}-arena-${tag}`;
  await addShow({ slug: arenaShow, year, month: 10, day: 2, placeId: arena });
  // Two more shows at the Hall, so Testville has a filter row; one has a fragment of Alpha only.
  const hall = await idOf("places", fixture.slugs.hall);
  const alpha = await idOf("works", fixture.slugs.alpha);
  const setType = await seedSetType();
  await addSetlist(await addShow({ slug: `${year}-late-1-${tag}`, year, month: 12, day: 1, placeId: hall }), setType, [{ workId: alpha }]);
  await addSetlist(await addShow({ slug: `${year}-late-2-${tag}`, year, month: 12, day: 2, placeId: hall }), setType, [{ workId: alpha, extent: "FRAGMENT" }]);
  // A band and an event whose names hold Jane's last name and the tag.
  const band = await entity("BAND");
  await row("bands", ["id", "name", "slug", "isHunterBand"], [band, `Hunter/Member ${tag} Band`, `hunter-member-band-${tag}`, true]);
  await addShow({ slug: `${year}-member-band-${tag}`, year, month: 11, day: 3, bandId: band });
  await query(`UPDATE shows SET "eventName" = $1 WHERE slug = $2`, [`Jane Member ${tag} Benefit`, fixture.shows[3]]);
}, 120_000);

afterAll(async () => {
  await counter.client.$disconnect();
  await resetDatabase(db);
});

describe("a search for a town (drawing SearchBoston)", () => {
  it("gives the town and the venue, each with its kind, where it is and its shows, and the town's shows as the best match", async () => {
    const { records, best, slugs } = await results(fixture.names.testville);
    const places = records.filter((one) => one.kind === "place");
    expect(places.map((one) => [one.label, one.kindWord, one.shows])).toEqual([
      // The town counts the shows at its venues: five at the Hall (the canceled one is not listed) and one at the Arena.
      [fixture.names.testville, "Town, TS", 6],
      [`${fixture.names.testville} Arena`, `Venue, ${fixture.names.testville}, TS`, 1],
    ]);
    expect(best?.record).toEqual({ kind: "Place", slug: `testville-${fixture.tag}` });
    expect(slugs).toEqual([fixture.shows[2], fixture.shows[4], fixture.shows[5], arenaShow, `${fixture.year}-late-1-${fixture.tag}`, `${fixture.year}-late-2-${fixture.tag}`]);
    expect(places[0].first?.slug).toBe(fixture.shows[2]);
  });

  it("keeps the search text, escaped, in the addresses of a pick, its × and \"Clear all\"", async () => {
    // The search folds signs away, so this text finds the town too.
    const text = `${fixture.names.testville} &`;
    const who = `band:${fixture.slugs.bandA}`;
    const { best } = await results(text, { who });
    const filters = best!.filters!;
    const q = new URLSearchParams([["q", text]]).toString();
    expect(q).toContain("%26");
    expect(barHref(filters.bar)).toBe(`/search?${q}`);
    expect(linkPills(filters.links, NO_BROWSER_FILTER, filters.bar).map((pill) => pill.href)).toEqual([`/search?${q}`]);
    expect(pickHref("song", fixture.slugs.alpha, NO_BROWSER_FILTER, filters.links, filters.bar)).toBe(`/search?who=${encodeURIComponent(who)}&song=${fixture.slugs.alpha}&${q}`);
    // The pick leaves the shows of band A.
    expect(filteredShows(best!.shows, filters).rows.map((one) => one.slug)).toEqual([fixture.shows[2], fixture.shows[5]]);
  });

  it("a picker's count leaves out a show where the song is only a fragment, as the list then does", async () => {
    const { best } = await results(fixture.names.testville, { song: fixture.slugs.alpha });
    const listed = filteredShows(best!.shows, best!.filters).rows;
    // Alpha is played at shows 2 and 4 and at the first late show; show 5 and the second late show have a fragment.
    expect(listed).toHaveLength(3);
    const options = await showPickOptions("song", PLAIN_SHOW_LIST, db, best!.record);
    expect(options.find((one) => one.value === fixture.slugs.alpha)?.count).toBe(3);
  });
});

describe("a search for a name that people, bands and events share (drawing SearchMelton)", () => {
  it("gives the person, the band and the event, and the person's shows as the best match", async () => {
    const { groups, best, events, slugs } = await results(`Member ${fixture.tag}`);
    expect(groups.find((group) => group.key === "people")?.records.map((one) => [one.kindWord, one.label, one.shows])).toEqual([
      // Jane plays at the two listed shows of band A.
      ["Person", fixture.names.jane, 2],
      ["Band", `Hunter/Member ${fixture.tag} Band`, 1],
    ]);
    expect(best?.record).toEqual({ kind: "Person", slug: `jane-member-${fixture.tag}` });
    expect(slugs).toEqual([fixture.shows[2], fixture.shows[5]]);
    // Two shows are a few: no filter row, as on a record's own page.
    expect(best?.filters).toBeNull();
    expect(events.map((one) => [one.label, one.cards.map((card) => card.slug)])).toEqual([[`Jane Member ${fixture.tag} Benefit`, [fixture.shows[3]]]]);
  });
});

describe("a search for a song", () => {
  it("counts its plays, and its shows include the ones with a fragment", async () => {
    const { records, best } = await results(fixture.names.alpha);
    expect(records.find((one) => one.slug === fixture.slugs.alpha)?.shows).toBe(3);
    expect(best?.total).toBe(3);
    expect(best?.shows.rows).toHaveLength(5);
  });

  it("says the song page's count line when the song has many rows", async () => {
    const late = await addShow({ slug: `${fixture.year}-late-3-${fixture.tag}`, year: fixture.year, month: 12, day: 3 });
    await addSetlist(late, await seedSetType(), [{ workId: await idOf("works", fixture.slugs.alpha) }]);
    const { best } = await results(fixture.names.alpha);
    expect(best?.countNote).toBe("4 performances, 2 more as a fragment");
  });
});

describe("a name another name of the record holds", () => {
  it("never lifts a record above one whose shown name has the text", async () => {
    // Beta has fewer shows than Alpha, whose hidden name starts with the text.
    await query(`UPDATE works SET "otherNames" = "otherNames" || $1::text[] WHERE slug = $2`, [[`Beta hidden ${fixture.tag}`], fixture.slugs.alpha]);
    const { best } = await results("beta");
    expect(best?.label).toBe(fixture.names.beta);
  });
});

describe("the totals of the records found", () => {
  it("are those of each record's own page", async () => {
    const { records } = await results(fixture.tag);
    expect(new Set(records.map((one) => one.kind))).toEqual(new Set(["place", "band", "person", "work"]));
    for (const one of records) {
      const total = {
        place: async () => (await getPublicPlacePage(one.slug!, db))?.totalShows,
        band: async () => (await getPublicBandPage(one.slug!, db))?.totalShows,
        person: async () => (await getPublicPersonPage(one.slug!, db))?.totalShows,
        work: async () => (await getPublicWorkPerformances(one.id, db)).total,
      }[one.kind];
      expect(one.shows, `${one.kind} ${one.label}`).toBe(await total());
    }
  });

  it("take a fixed number of queries, however many records are found, and say how many matched", async () => {
    const totals = async (text: string) => {
      const found = await find(text, counter.client);
      counter.reset();
      const { groups } = await foundRecords(found, counter.client);
      return { groups, queries: counter.count() };
    };
    const few = await totals(`${fixture.names.testville} Arena`);
    expect(few.groups.map((group) => [group.found, group.records.length])).toEqual([[1, 1]]);
    for (let n = 1; n <= 25; n++) await addShow({ slug: `${fixture.year}-many-${n}-${fixture.tag}`, year: fixture.year, month: 1, day: n, placeId: await place(`Many ${n} ${fixture.tag}`, `many-${n}-${fixture.tag}`, null) });
    const many = await totals(`many`);
    expect(many.groups.map((group) => [group.found, group.records.length])).toEqual([[25, FIND_LIMIT]]);
    expect(many.queries).toBe(few.queries);
  }, 60_000);
});

describe("a search with no best match", () => {
  it("has no best match and no shows when nothing has a show", async () => {
    const { records, best } = await results(`nothing-${fixture.tag}`);
    expect(records).toEqual([]);
    expect(best).toBeNull();
  });
});

describe("a typed date", () => {
  /** The rows and the count of the date's own page. */
  const ownPage = async (period: string) => {
    const { cards, flags } = await listShowCards(PLAIN_SHOW_LIST, db);
    const filter = listFilterOf(`/shows/${period}`, PLAIN_SHOW_LIST);
    const { shows } = listFacts(flags, filter);
    return { cards, shows };
  };

  it("lists every public show, however many, with the count of the date's own page", async () => {
    const { year } = fixture;
    for (let n = 0; n < 101; n++) await addShow({ slug: `${year}-crowd-${n}-${fixture.tag}`, year, month: 2, day: 1 + (n % 28) });
    for (const period of [String(year), `${year}-02`, `${year}-08`]) {
      const { date } = await results(period);
      expect(date?.total, period).toBe((await ownPage(period)).shows);
      expect(date?.counted.size, period).toBe(date?.total);
    }
    const { date } = await results(String(year));
    expect(date!.total).toBeGreaterThan(100);
    // The canceled show is listed with its notice and is not in the count; the private one is not listed.
    expect(date!.cards).toHaveLength(date!.total + 1);
    expect(date!.cards.find((card) => card.slug === fixture.shows[6])?.statusWords).toBe("Canceled");
    expect(date!.cards.some((card) => card.slug === fixture.shows[7])).toBe(false);
  }, 120_000);

  it("with no show offers its year, which has shows; a year with none offers nothing", async () => {
    const { date } = await results(`${fixture.year}-12-30`);
    expect(date?.cards).toEqual([]);
    expect(date?.year).toEqual({ year: fixture.year, href: `/shows/${fixture.year}` });
    expect((await results(`${fixture.year - 1}-12-30`)).date?.year ?? null).toBeNull();
  });

  it("with only a canceled show lists it, counts none and offers the year", async () => {
    const { date } = await results(`${fixture.year}-08-01`);
    expect(date?.cards.map((card) => card.slug)).toEqual([fixture.shows[6]]);
    expect(date?.total).toBe(0);
    expect(date?.year?.year).toBe(fixture.year);
  });
});
