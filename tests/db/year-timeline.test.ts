import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getTimelineCards } from "@/lib/data/cards";
import { getShowCards } from "@/lib/data/public/cards";
import { listPublicShows } from "@/lib/data/public/show-list";
import { getPrisma } from "@/lib/db";
import { PLAIN_SHOW_LIST } from "@/lib/shows/show-list";
import { query } from "../support/auth-fixtures";
import { queryCounter } from "../support/query-counter";
import { resetDatabase } from "../support/reset-database";
import { addShow } from "../support/show-builder";
import { addTimelineFacts, seedShowList, type ShowListFixture, type TimelineFacts } from "../support/public-show-list-seed";

/**
 * The year list's timeline (HSA-385) on an invented year: a year-only show, a month-only show,
 * an incomplete set, a shared bill and a show note. Each card carries what the page shows, from
 * the shared modules, in the show order.
 */
const db = getPrisma();
let fixture: ShowListFixture;
let facts: TimelineFacts;
const SHOWS = [1, 2, 3, 4, 5] as const;

const yearCards = async () => (await listPublicShows({ ...PLAIN_SHOW_LIST, date: "1981" }, db)).cards;
/** The same shows as full cards (`getShowCards`): the bill, the note lead and the count are not on a timeline card. */
const fullCards = async () => getShowCards((await yearCards()).map((card) => card.id), db);

beforeAll(async () => {
  await resetDatabase(db);
  fixture = await seedShowList({ year: 1981 });
  facts = await addTimelineFacts(fixture);
});

afterAll(async () => {
  await resetDatabase(db);
});

describe("the year list's cards", () => {
  it("lists the year in show order: the year-only show first, the month-only show first in its month", async () => {
    const cards = await yearCards();
    expect(cards.map((card) => card.slug)).toEqual(SHOWS.map((n) => fixture.shows[n]));
    expect(cards.map((card) => [card.date.dateMonth, card.date.dateDay])).toEqual([
      [null, null],
      [3, 1],
      [5, 13],
      [5, 20],
      [7, null],
    ]);
  });

  it("gives a shared bill: the act Hunter opened for, then the others; never a private act", async () => {
    const cards = await fullCards();
    const three = cards.find((card) => card.slug === fixture.shows[3]);
    expect(three?.bill).toEqual({ openedFor: [facts.headliner], with: [facts.partner] });
    expect(cards.filter((card) => card !== three).every((card) => card.bill === null)).toBe(true);
    expect(JSON.stringify(cards)).not.toContain(facts.secretAct);
  });

  it("gives the incomplete reason, the first line of the public note, cut short, and the count", async () => {
    const cards = await fullCards();
    expect(JSON.stringify(await yearCards())).not.toContain(facts.secretNote);
    const two = cards.find((card) => card.slug === fixture.shows[2]);
    expect(two?.incompleteReasons).toEqual([facts.reason]);
    expect(two?.noteLead?.startsWith("First line of the show note with a song in it, and more words")).toBe(true);
    expect(two?.noteLead?.endsWith("…")).toBe(true);
    expect(two?.noteLead).not.toContain("Second line");
    // Alpha › Beta, a fragment of Gamma, a private segment and a private work: three songs and the fragment.
    expect(two?.count).toEqual({ songs: 3, fragments: [{ title: fixture.names.gamma, aborted: false }] });
    expect(JSON.stringify(cards)).not.toContain(facts.secretNote);
    // A show with no note, no reason and no setlist has none of them.
    expect([cards[0]?.noteLead, cards[0]?.incompleteReasons, cards[0]?.count.songs]).toEqual([null, [], 0]);
  });

  it("reads the cards in a fixed number of queries, whatever the number of shows", async () => {
    const counter = queryCounter();
    try {
      const ids = await Promise.all(SHOWS.map(async (n) => (await query<{ id: number }>(`SELECT id FROM shows WHERE slug = $1`, [fixture.shows[n]]))[0].id));
      // Show 2 alone: it has a place and a setlist, so every read runs (a show with no place skips the place tree).
      counter.reset();
      await getShowCards(ids.slice(1, 2), counter.client);
      const one = counter.count();
      counter.reset();
      await getShowCards(ids, counter.client);
      expect(counter.count()).toBe(one);
      // The shows, with their bill and first note, are one query.
      expect(counter.queries().filter((sql) => sql.includes('FROM "public"."shows"') && sql.includes("bill_entries"))).toHaveLength(1);
      // The timeline cards (HSA-601): eleven queries, with the place tree, for one show or five.
      counter.reset();
      await getTimelineCards(ids.slice(1, 2), counter.client);
      expect(counter.count()).toBe(11);
      counter.reset();
      await getTimelineCards(ids, counter.client);
      expect(counter.count()).toBe(11);
    } finally {
      await counter.client.$disconnect();
    }
  });

  // Last: it adds a show to the year.
  it("puts the month-only show before a full-dated show of the same month", async () => {
    const five = (await query<{ bandId: number }>(`SELECT "bandId" FROM shows WHERE slug = $1`, [fixture.shows[5]]))[0];
    const slug = `${fixture.shows[5]}-dated`;
    await addShow({ slug, year: 1981, month: 7, day: 2, bandId: five.bandId });
    const cards = await yearCards();
    const july = cards.filter((card) => card.date.dateMonth === 7).map((card) => card.slug);
    expect(july).toEqual([fixture.shows[5], slug]);
  });
});
