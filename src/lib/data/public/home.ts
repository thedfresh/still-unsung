import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { PLAIN_SHOW_LIST, monthDayText, type MonthDay } from "@/lib/shows/show-list";
import { readFeatured, type FeaturedPages } from "./featured";
import { readRecentlyUpdated, type RecentlyUpdatedShow } from "./recent-updates";
import { listPublicShowIndex, listPublicShows } from "./show-list";
import type { PublicTimelineCard } from "./card-types";
import type { PublicShowIndex } from "./show-list-types";

/** At most this many shows on today's date show on the homepage; the rest are one link away. */
export const TODAY_LIMIT = 10;
/** The rows of "Recently updated" on the homepage (HSA-667). */
export const UPDATED_LIMIT = 5;

export interface PublicHome {
  /** The listed shows (item 189) on this month and day in any year: the first `TODAY_LIMIT` cards and the total. */
  today: { total: number; cards: PublicTimelineCard[] };
  /** The featured row: the Field Guide's eras and the counts of Hunter on tape. */
  featured: FeaturedPages;
  /** "Recently updated": the newest `UPDATED_LIMIT` shows with a public change, from Recent updates' rows. */
  updated: RecentlyUpdatedShow[];
  /** The years with their counts and the six band groups with theirs, as the shows index gives them. */
  index: PublicShowIndex;
}

/**
 * Everything the homepage reads (HSA-387, HSA-667), in parallel: the shows on this day, the
 * featured cards, the recently updated shows and the shows index. Each uses its own page's read
 * (the show list, the tapes page, Recent updates), which share the show index within a request;
 * the page counts nothing itself. A fixed number of queries.
 */
export async function getPublicHome(on: MonthDay, db: PrismaClient = getPrisma()): Promise<PublicHome> {
  const [today, featured, updated, index] = await Promise.all([
    listPublicShows({ ...PLAIN_SHOW_LIST, on: monthDayText(on) }, db, { cards: TODAY_LIMIT }),
    readFeatured(db),
    readRecentlyUpdated(UPDATED_LIMIT, db),
    listPublicShowIndex({ band: [] }, db),
  ]);
  return { today: { total: today.total, cards: today.cards }, featured, updated, index };
}
