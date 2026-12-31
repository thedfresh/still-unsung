import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPrisma } from "@/lib/db";
import { bestShows, foundRecords } from "@/lib/data/public/search-shows";
import { find } from "@/lib/data/search";
import { query } from "../support/auth-fixtures";
import { seedShowList, type ShowListFixture } from "../support/public-show-list-seed";
import { resetDatabase } from "../support/reset-database";
import { addShow, entity, row } from "../support/show-builder";

// The search results page's data (HSA-678), on invented shows (`seedShowList`): the records found
// with their totals, and the best match with its shows. Synthetic data only.

const db = getPrisma();
let fixture: ShowListFixture;
let arenaShow: string;

/** The records, the best match and its shows for a search. */
async function results(text: string, params: Record<string, string> = {}) {
  const found = await find(text, db);
  const records = await foundRecords(found.groups.flatMap((group) => group.items), db);
  const best = await bestShows(records, text, params, db);
  return { found, records, best, slugs: best?.shows.rows.map((row) => row.slug) ?? [] };
}

beforeAll(async () => {
  await resetDatabase(db);
  fixture = await seedShowList();
  const { tag, year } = fixture;
  // A venue inside Testville whose name holds the town's name, with one show.
  const town = (await query<{ id: number }>(`SELECT "placeId" AS id FROM place_names WHERE name = $1`, [fixture.names.testville]))[0]!.id;
  const arena = await entity("PLACE");
  await row("places", ["id", "parentId", "slug"], [arena, town, `testville-arena-${tag}`]);
  await row("place_names", ["id", "placeId", "name", "position"], [await entity("PLACE_NAME"), arena, `${fixture.names.testville} Arena`, 1]);
  arenaShow = `${year}-arena-${tag}`;
  await addShow({ slug: arenaShow, year, month: 10, day: 2, placeId: arena });
  // A band and an event whose names hold Jane's last name and the tag.
  const band = await entity("BAND");
  await row("bands", ["id", "name", "slug", "isHunterBand"], [band, `Hunter/Member ${tag} Band`, `hunter-member-band-${tag}`, true]);
  await addShow({ slug: `${year}-member-band-${tag}`, year, month: 11, day: 3, bandId: band });
  await query(`UPDATE shows SET "eventName" = $1 WHERE slug = $2`, [`Jane Member ${tag} Benefit`, fixture.shows[3]]);
}, 120_000);

afterAll(async () => {
  await resetDatabase(db);
});

describe("a search for a town (drawing SearchBoston)", () => {
  it("gives the town and the venue, each with its shows, and the town's shows as the best match", async () => {
    const { records, best, slugs } = await results(fixture.names.testville);
    const places = records.filter((one) => one.kind === "place");
    expect(places.map((one) => one.label)).toEqual([fixture.names.testville, `${fixture.names.testville} Arena`]);
    // The town counts the shows at its venues: three at the Hall (the canceled one is not listed) and one at the Arena.
    expect(places.map((one) => one.shows)).toEqual([4, 1]);
    expect(best?.record).toEqual({ kind: "Place", slug: `testville-${fixture.tag}` });
    expect(slugs).toEqual([fixture.shows[2], fixture.shows[4], fixture.shows[5], arenaShow]);
  });

  it("keeps the search text in every address of the one filter row", async () => {
    const { best } = await results(fixture.names.testville);
    expect(best?.filters?.bar.path).toBe("/search");
    expect(best?.filters?.bar.keep).toEqual([["q", fixture.names.testville]]);
  });
});

describe("a search for a name that people, bands and events share (drawing SearchMelton)", () => {
  it("gives the band and the event, and the shows of the best match", async () => {
    const text = `Member ${fixture.tag}`;
    const { found, records, best } = await results(text);
    expect(records.map((one) => one.label)).toContain(`Hunter/Member ${fixture.tag} Band`);
    expect(found.events.map((one) => one.label)).toEqual([`Jane Member ${fixture.tag} Benefit`]);
    expect(found.events[0]?.listing.rows.map((one) => one.id)).toHaveLength(1);
    expect(best).not.toBeNull();
    expect(best?.shows.rows.length).toBe(records.find((one) => one.label === best?.label)?.shows);
  });
});

describe("a search with no best match", () => {
  it("has no best match and no shows when nothing has a show", async () => {
    const { records, best } = await results(`nothing-${fixture.tag}`);
    expect(records).toEqual([]);
    expect(best).toBeNull();
  });

  it("a day with no show offers its year, which has shows; a year with none offers nothing", async () => {
    const day = await find(`${fixture.year}-12-30`, db);
    expect(day.shows).toEqual([]);
    expect(day.date?.year).toEqual({ words: String(fixture.year), href: `/shows/${fixture.year}` });
    const empty = await find(`${fixture.year - 1}-12-30`, db);
    expect(empty.date?.year ?? null).toBeNull();
  });
});
