import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getShowCards } from "@/lib/data/public/cards";
import { listPublicShows } from "@/lib/data/public/show-list";
import { getPublicWorkPerformances } from "@/lib/data/public/work-performances";
import { getPrisma } from "@/lib/db";
import { placeLineText } from "@/lib/data/wording";
import { PLAIN_SHOW_LIST } from "@/lib/shows/show-list";
import { queryCounter } from "../support/query-counter";
import { resetDatabase } from "../support/reset-database";
import { addRegionAboveTestville, seedShowList, type ShowListFixture } from "../support/public-show-list-seed";

// The town on every show line (HSA-379): a show card and a song's performance row carry the place
// line "Venue, Town, ST", built from one read of the place tree. Invented data only.

const db = getPrisma();
const counter = queryCounter();
let fixture: ShowListFixture;

beforeEach(async () => {
  await resetDatabase(db);
  fixture = await seedShowList({ year: 1978 });
});

afterAll(async () => {
  await counter.client.$disconnect();
});

async function cardLine(): Promise<string> {
  const card = (await listPublicShows({ ...PLAIN_SHOW_LIST, date: String(fixture.year) }, db)).cards.find((one) => one.slug === fixture.shows[2]);
  return placeLineText(card?.placeLine ?? []);
}

async function songLine(): Promise<string> {
  const alpha = await db.work.findFirstOrThrow({ where: { slug: fixture.slugs.alpha }, select: { id: true } });
  const row = (await getPublicWorkPerformances(alpha.id, {}, db)).rows.find((one) => one.show.slug === fixture.shows[2]);
  return placeLineText(row?.show.placeLine ?? []);
}

describe("the place line on show lines", () => {
  it("gives a show card and a song row the venue, the town and the region, each part linked", async () => {
    await addRegionAboveTestville(fixture);
    const line = `${fixture.names.hall}, ${fixture.names.testville}, TS`;
    expect(await cardLine()).toBe(line);
    expect(await songLine()).toBe(line);
    const [card] = await getShowCards([(await db.show.findFirstOrThrow({ where: { slug: fixture.shows[2] } })).id], db);
    expect(card.placeLine.map((part) => part.slug)).toEqual([fixture.slugs.hall, `testville-${fixture.tag}`, `ts-region-${fixture.tag}`]);
  });

  it("skips a private town and shows its region", async () => {
    await addRegionAboveTestville(fixture, { townPublic: false });
    const line = `${fixture.names.hall}, TS`;
    expect(await cardLine()).toBe(line);
    expect(await songLine()).toBe(line);
    // The private town appears nowhere in the line: not its name, its slug or a link to it.
    const town = `testville-${fixture.tag}`;
    const showId = (await db.show.findFirstOrThrow({ where: { slug: fixture.shows[2] } })).id;
    const [card] = await getShowCards([showId], db);
    const alpha = await db.work.findFirstOrThrow({ where: { slug: fixture.slugs.alpha }, select: { id: true } });
    const row = (await getPublicWorkPerformances(alpha.id, {}, db)).rows.find((one) => one.show.slug === fixture.shows[2]);
    for (const placeLine of [card.placeLine, row?.show.placeLine ?? []]) {
      expect(placeLine.length).toBeGreaterThan(0);
      const everything = JSON.stringify(placeLine);
      expect(everything).not.toContain(town);
      expect(everything).not.toContain(fixture.names.testville);
      expect(placeLine.map((part) => part.slug)).not.toContain(town);
      expect(placeLine.map((part) => part.name)).not.toContain(fixture.names.testville);
    }
  });

  it("reads the place tree once for a list, never once per show", async () => {
    await addRegionAboveTestville(fixture);
    const ids = (await db.show.findMany({ where: { slug: { in: Object.values(fixture.shows) } }, select: { id: true } })).map((show) => show.id);
    const queriesFor = async (some: number[]) => {
      counter.reset();
      await getShowCards(some, counter.client);
      return counter.count();
    };
    // One show and every show run the same number of queries: the tree read is one of them.
    expect(await queriesFor(ids)).toBe(await queriesFor(ids.slice(1, 2)));
  });
});
