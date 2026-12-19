import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getShowCards } from "@/lib/data/public/cards";
import { getPublicShow } from "@/lib/data/public/show";
import { getPublicSegmentQuotes } from "@/lib/data/public/show-details";
import { getPrisma } from "@/lib/db";
import { buildShowSetlist } from "@/lib/shows/setlist";
import { seedPublicShow, type PublicShowFixture } from "../support/public-show-seed";
import { seedShowList, type ShowListFixture } from "../support/public-show-list-seed";
import { resetDatabase } from "../support/reset-database";

/**
 * The show cards' setlist (HSA-585): a card draws the show page's Complete view lines and numbered
 * notes, from the same sets, by either read of the segments; and a card knows whether the show has
 * a public recording.
 */
const db = getPrisma();
let show: PublicShowFixture;
let list: ShowListFixture;

beforeAll(async () => {
  await resetDatabase(db);
  show = await seedPublicShow();
  list = await seedShowList();
}, 60_000);

afterAll(async () => {
  await resetDatabase(db);
});

describe("getShowCards", () => {
  it("gives a card the Complete view's lines and notes for the same show, by the joined and the batched read", async () => {
    const page = (await getPublicShow(show.slug, db))!;
    const setlist = buildShowSetlist(page.sets, new Map(), await getPublicSegmentQuotes(page.sets, db));
    // The invented show has fragments, a song's guests, its own notes and a quote: several numbered notes.
    expect(setlist.notes.length).toBeGreaterThan(2);
    for (const batched of [false, true]) {
      const [card] = await getShowCards([show.showId], db, { batched });
      expect(card.lines.notes, `batched: ${batched}`).toEqual(setlist.notes);
      expect(card.lines.sets, `batched: ${batched}`).toEqual(setlist.sets);
      expect(card.listed).toBe(true);
    }
  });

  it("marks a show with a public recording, and not one without", async () => {
    const [withRecording] = await getShowCards([show.showId], db);
    expect(withRecording.hasRecording).toBe(true);
    const ids = (await db.show.findMany({ where: { slug: { in: Object.values(list.shows) } }, select: { id: true } })).map((row) => row.id);
    const cards = await getShowCards(ids, db);
    expect(cards.length).toBeGreaterThan(0);
    expect(cards.every((card) => !card.hasRecording)).toBe(true);
  });

  it("says a show with no set has no setlist", async () => {
    const [yearOnly] = await getShowCards([(await db.show.findFirstOrThrow({ where: { slug: list.shows[1] }, select: { id: true } })).id], db);
    expect(yearOnly.listed).toBe(false);
    expect(yearOnly.lines.sets).toEqual([]);
  });
});
