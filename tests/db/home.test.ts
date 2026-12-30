import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getPublicHome, UPDATED_LIMIT } from "@/lib/data/public/home";
import { readFieldGuideCard } from "@/lib/data/public/featured";
import { readRecentlyUpdated } from "@/lib/data/public/recent-updates";
import { readTapesCounts, readTapesWanted } from "@/lib/data/public/tapes-wanted";
import { getPrisma } from "@/lib/db";
import { todayMonthDay } from "@/lib/shows/show-list";
import { seedActors } from "../support/actors";
import { queryCounter } from "../support/query-counter";
import { resetDatabase } from "../support/reset-database";
import { entity, row } from "../support/show-builder";
import { storedUpdate } from "../support/stored-updates";
import { seedShowList, type ShowListFixture } from "../support/public-show-list-seed";

/**
 * The homepage's reads (HSA-387, HSA-667) on invented shows: On this day finds a show on today's
 * month and day in any year; the featured cards read the Field Guide's chapters and the tapes
 * page's counts; Recently updated reads the rows of Recent updates, one row per show.
 */
const db = getPrisma();
const today = todayMonthDay();
let fixture: ShowListFixture;
let showIds: Record<number, number>;

beforeAll(async () => {
  await resetDatabase(db);
  fixture = await seedShowList({ on: today });
  await seedActors();
  const shows = await db.show.findMany({ where: { slug: { in: Object.values(fixture.shows) } }, select: { id: true, slug: true } });
  showIds = Object.fromEntries(Object.entries(fixture.shows).map(([n, slug]) => [Number(n), shows.find((show) => show.slug === slug)!.id]));
});

afterAll(async () => {
  await resetDatabase(db);
});

describe("On this day", () => {
  it("lists an invented show on today's month and day", async () => {
    const home = await getPublicHome(today, db);
    expect(home.today.cards.map((card) => card.slug)).toEqual([fixture.shows[3]]);
    expect(home.today.total).toBe(1);
  });
});

describe("the featured cards", () => {
  const GUIDE = "Opening text.\n\n## The early years (1961-69)\n\nInvented text.\n\n## The road (1978-1984)\n\nMore invented text.\n\n## Later\n\nThe end.";
  let guideId: number;

  beforeEach(async () => {
    await db.guidePage.deleteMany({ where: { slug: "field-guide" } });
    guideId = await entity("GUIDE_PAGE");
    await row("guide_pages", ["id", "title", "body", "slug"], [guideId, "Invented Field Guide", GUIDE, "field-guide"]);
  });

  it("lists each chapter of the Field Guide with its years, as a link to the chapter", async () => {
    expect(await readFieldGuideCard(db)).toEqual({
      href: "/guides/field-guide",
      eras: [
        { title: "The early years", years: "1961–69", href: "/guides/field-guide#the-early-years" },
        { title: "The road", years: "1978–84", href: "/guides/field-guide#the-road" },
        { title: "Later", years: null, href: "/guides/field-guide#later" },
      ],
    });
  });

  it("follows a renamed chapter, and is hidden when the guide is private or has no text", async () => {
    await db.guidePage.update({ where: { id: guideId }, data: { body: GUIDE.replace("The road", "On the road") } });
    expect((await readFieldGuideCard(db))!.eras[1].href).toBe("/guides/field-guide#on-the-road");
    await db.guidePage.update({ where: { id: guideId }, data: { body: "   " } });
    expect(await readFieldGuideCard(db)).toBeNull();
    await db.guidePage.update({ where: { id: guideId }, data: { body: GUIDE } });
    await db.entity.update({ where: { id: guideId }, data: { isPublic: false } });
    expect(await readFieldGuideCard(db)).toBeNull();
    expect((await getPublicHome(today, db)).featured.fieldGuide).toBeNull();
  });

  it("counts the tapes as the tapes page's tabs do", async () => {
    const counts = await readTapesCounts(db);
    const page = await readTapesWanted("recordings", db);
    expect(counts.withRecording).toBe(page.counts.recordings);
    expect(counts.withoutRecording).toBe(page.counts.setlist + page.counts.none);
    expect(counts.withoutRecording).toBeGreaterThan(0);
  });
});

describe("Recently updated", () => {
  beforeEach(async () => {
    await db.recentUpdate.deleteMany();
  });

  it("is empty with no change since the import", async () => {
    expect(await readRecentlyUpdated(UPDATED_LIMIT, db)).toEqual([]);
    expect((await getPublicHome(today, db)).updated).toEqual([]);
  });

  it("gives the newest shows first, one row per show with every type of its changes, never a private show or a change about no show", async () => {
    const at = (minutes: number) => new Date(Date.UTC(2026, 11, 1, 12, minutes));
    await storedUpdate("NEW_SETLIST", at(1), { show: showIds[1] });
    await storedUpdate("RECORDING_ADDED", at(2), { show: showIds[2], line: "SBD recording" });
    await storedUpdate("SHOW_NOTES", at(3), { show: showIds[1] });
    await storedUpdate("START_TIME", at(4), { show: showIds[7] });
    await storedUpdate("SONG_CREDITS", at(5), {});
    const rows = await readRecentlyUpdated(UPDATED_LIMIT, db);
    expect(rows.map((one) => [one.row.href, one.kinds])).toEqual([
      [`/shows/${fixture.shows[1]}`, ["SHOW_NOTES", "NEW_SETLIST"]],
      [`/shows/${fixture.shows[2]}`, ["RECORDING_ADDED"]],
    ]);
  });

  it("stops at its limit of shows", async () => {
    for (const n of [1, 2, 3, 4, 5, 6]) await storedUpdate("SETLIST_CORRECTION", new Date(Date.UTC(2026, 11, 2, n)), { show: showIds[n] });
    const rows = await readRecentlyUpdated(UPDATED_LIMIT, db);
    expect(rows.map((one) => one.row.href)).toEqual([6, 5, 4, 3, 2].map((n) => `/shows/${fixture.shows[n as 1]}`));
  });
});

describe("the whole homepage", () => {
  it("reads in a fixed number of queries", async () => {
    for (const n of [1, 2, 3, 4, 5, 6]) await storedUpdate("NEW_DATE", new Date(Date.UTC(2026, 11, 3, n)), { show: showIds[n] });
    const counter = queryCounter();
    try {
      counter.reset();
      await getPublicHome(today, counter.client);
      // Logged for the pull request: the queries of one homepage read, with no request cache.
      console.info(`homepage read: ${counter.count()} queries`);
      // 36 today: the shows on this day, the featured cards (the guide page, the tapes page's views), Recently updated and the shows index, each a fixed set.
      expect(counter.count()).toBeLessThanOrEqual(40);
    } finally {
      await counter.client.$disconnect();
    }
  });
});
