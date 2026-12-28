import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { LISTED_KINDS } from "@/lib/updates/updates-view";
import { FEED_LIMIT, feedDayOf, feedDayStart, nextFeedDay, type FeedDay } from "@/lib/updates/updates-feed";
import { groupUpdates, publicUpdatesOf, STORED_UPDATE_SELECT } from "./recent-updates";

/** How many stored rows one read takes while it looks for days. */
const PAGE = 500;

/** Up to `limit` days, newest first, that have a stored row of a listed type before `before`. Reads the times only, a page at a time. */
async function daysWithRows(db: PrismaClient, before: Date, limit: number): Promise<string[]> {
  const days = new Set<string>();
  let cursor: number | undefined;
  while (days.size < limit) {
    const page = await db.recentUpdate.findMany({
      where: { changedAt: { lt: before }, kind: { in: [...LISTED_KINDS] } },
      orderBy: [{ changedAt: "desc" }, { id: "desc" }],
      select: { id: true, changedAt: true },
      take: PAGE,
      ...(cursor === undefined ? {} : { cursor: { id: cursor }, skip: 1 }),
    });
    for (const row of page) days.add(feedDayOf(row.changedAt));
    if (page.length < PAGE) break;
    cursor = page[page.length - 1].id;
  }
  // Only the days count here, not their rows: the caller reads each day's rows in full.
  return [...days].slice(0, limit);
}

/**
 * The days of the feed (HSA-659; data-model item 227), newest first: each finished day (in US
 * Eastern time; today is not yet) with a change of a listed type that a public reader may see
 * (`publicUpdatesOf`, the page's own check). A day with nothing left is not in the list. The feed
 * holds the newest `FEED_LIMIT` days. A fixed number of queries for each batch of days.
 */
export async function readFeedDays(db: PrismaClient = getPrisma(), now: Date = new Date()): Promise<FeedDay[]> {
  const found: FeedDay[] = [];
  let before = feedDayStart(feedDayOf(now));
  while (found.length < FEED_LIMIT) {
    const days = await daysWithRows(db, before, FEED_LIMIT);
    if (days.length === 0) break;
    const stored = await db.recentUpdate.findMany({
      where: { changedAt: { gte: feedDayStart(days[days.length - 1]), lt: feedDayStart(nextFeedDay(days[0])) }, kind: { in: [...LISTED_KINDS] } },
      orderBy: [{ changedAt: "desc" }, { id: "desc" }],
      select: { ...STORED_UPDATE_SELECT, changedAt: true },
    });
    const visible = await publicUpdatesOf(stored, db);
    const dayOf = new Map(stored.map((row) => [row.id, feedDayOf(row.changedAt)]));
    for (const day of days) {
      const rows = visible.rows.filter((row) => dayOf.get(row.id) === day);
      const groups = groupUpdates({ rows, showRows: visible.showRows }, LISTED_KINDS);
      if (groups.length > 0) found.push({ day, groups });
      if (found.length === FEED_LIMIT) break;
    }
    before = feedDayStart(days[days.length - 1]);
  }
  return found;
}
