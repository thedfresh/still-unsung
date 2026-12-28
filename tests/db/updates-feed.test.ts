import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UpdateKind } from "@/generated/prisma/enums";
import { readFeedDays } from "@/lib/data/public/updates-feed";
import { addUser } from "@/lib/data/users";
import { getPrisma } from "@/lib/db";
import { buildFeed } from "@/lib/rss";
import { feedItems } from "@/lib/updates/updates-feed";
import { resetDatabase } from "../support/reset-database";
import { addShow } from "../support/show-builder";
import { inventedTuneAndBand, storedUpdate, type StoredAt } from "../support/stored-updates";

// The feed of Recent updates (HSA-659) on invented data. The rows are written here directly: how a
// save stores them, and how an undo removes them, is `tests/db/recent-updates.test.ts`.

const db = getPrisma();
const ids = { open: 0, hidden: 0, tune: 0 };
const NOW = new Date("2026-12-28T15:00:00Z"); // 10 am on December 28, Eastern

const stored = (kind: UpdateKind, at: string, where: StoredAt = {}) => storedUpdate(kind, new Date(at), where);

beforeAll(async () => {
  await resetDatabase(db);
  await addUser({ email: "admin@example.test", role: "ADMIN" });
  const { tune, bandId } = await inventedTuneAndBand();
  ids.tune = tune;
  ids.open = await addShow({ slug: "1979-05-06-open", year: 1979, month: 5, day: 6, bandId });
  ids.hidden = await addShow({ slug: "1979-05-09-hidden", year: 1979, month: 5, day: 9, bandId, isPublic: false });

  // December 27, Eastern: 11 pm Eastern is already December 28 in UTC.
  await stored("NEW_DATE", "2026-12-28T04:30:00Z", { show: ids.open });
  await stored("SETLIST_CORRECTION", "2026-12-27T15:00:00Z", { show: ids.open, line: "Corrected “Invented Tune”", named: [ids.tune] });
  await stored("START_TIME", "2026-12-27T16:00:00Z", { show: ids.open });
  // December 26: only counted types, so no entry.
  await stored("START_TIME", "2026-12-26T16:00:00Z", { show: ids.open });
  await stored("SONG_CREDITS", "2026-12-26T17:00:00Z", { named: [ids.tune] });
  // December 25: only a private show, so no entry.
  await stored("NEW_DATE", "2026-12-25T16:00:00Z", { show: ids.hidden });
  // December 24: a recording.
  await stored("RECORDING_ADDED", "2026-12-24T16:00:00Z", { show: ids.open, line: "Audience recording" });
  // Today, December 28 (Eastern): not finished, so not in the feed.
  await stored("NEW_SETLIST", "2026-12-28T14:00:00Z", { show: ids.open });
  // Older: 40 more days with a change each.
  for (let day = 1; day <= 40; day++) {
    const at = new Date(Date.UTC(2026, 10, 20) - day * 86_400_000 + 16 * 3_600_000).toISOString();
    await stored("NEW_DATE", at, { show: ids.open });
  }
}, 60_000);

afterAll(() => resetDatabase(db));

describe("the days of the feed", () => {
  it("has one day for each finished day with a listed change, newest first, none for counted types only, a private show or today", async () => {
    const days = await readFeedDays(db, NOW);
    expect(days.slice(0, 3).map((day) => day.day)).toEqual(["2026-12-27", "2026-12-24", "2026-11-19"]);
    expect(days[0].groups.map((group) => [group.kind, group.shows.map((show) => [show.row.href, ...show.lines])])).toEqual([
      ["NEW_DATE", [["/shows/1979-05-06-open"]]],
      ["SETLIST_CORRECTION", [["/shows/1979-05-06-open", "Corrected “Invented Tune”"]]],
    ]);
  });

  it("holds the newest 30 days", async () => {
    expect(await readFeedDays(db, NOW)).toHaveLength(30);
  });

  it("leaves out a row whose named record is private now, and the day when nothing is left", async () => {
    await db.entity.update({ where: { id: ids.tune }, data: { isPublic: false } });
    const days = await readFeedDays(db, NOW);
    expect(days[0].day).toBe("2026-12-27");
    expect(days[0].groups.map((group) => group.kind)).toEqual(["NEW_DATE"]);
    await db.recentUpdate.deleteMany({ where: { kind: "NEW_DATE", changedAt: new Date("2026-12-28T04:30:00Z") } });
    expect((await readFeedDays(db, NOW))[0].day).toBe("2026-12-24");
    await db.entity.update({ where: { id: ids.tune }, data: { isPublic: true } });
  });

  it("draws a valid feed: full addresses, dates, permanent IDs and escaped text", async () => {
    const xml = buildFeed("https://example.test", feedItems("https://example.test", await readFeedDays(db, NOW)));
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml.match(/<item>/g)).toHaveLength(30);
    expect(xml).toContain("<title>Updates for December 24, 2026</title>");
    expect(xml).toContain('<guid isPermaLink="false">recent-updates-2026-12-24</guid>');
    expect(xml).toContain("<link>https://example.test/updates</link>");
    expect(xml).toContain("&lt;a href=&quot;https://example.test/shows/1979-05-06-open&quot;&gt;");
    expect(xml).not.toMatch(/<a href/);
  });
});
