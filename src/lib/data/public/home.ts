import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { addedShowIds } from "@/lib/data/changes/added";
import { getTimelineCards } from "@/lib/data/cards";
import { PLAIN_SHOW_LIST, monthDayText, type MonthDay } from "@/lib/shows/show-list";
import { listPublicShowIndex, listPublicShows, listShowFlags } from "./show-list";
import type { PublicTimelineCard } from "./card-types";
import type { PublicShowIndex } from "./show-list-types";

/** At most this many shows on today's date show on the homepage; the rest are one link away. */
export const TODAY_LIMIT = 10;
/** At most this many recently added shows show on the homepage. */
export const RECENT_LIMIT = 6;

export interface PublicHome {
  /** The listed shows (item 189) on this month and day in any year: the first `TODAY_LIMIT` cards and the total. */
  today: { total: number; cards: PublicTimelineCard[] };
  /** The shows added after the import, newest first (`addedShowIds`). Empty at launch. */
  recent: PublicTimelineCard[];
  /** The years with their counts and the six band groups with theirs, as the shows index gives them. */
  index: PublicShowIndex;
  /** The facts of every public show, for the pill row (HSA-595). */
  pills: Awaited<ReturnType<typeof listShowFlags>>;
}

/**
 * Everything the homepage reads (HSA-387), in four parallel reads: the shows on this day, the
 * shows index, the recently added shows and the pill row's show facts. Each uses the show list's and the counting module's
 * reads, which share the show index within a request; the page counts nothing itself. The cards
 * are timeline cards (`getTimelineCards`), and only the ones the page draws load.
 */
export async function getPublicHome(on: MonthDay, db: PrismaClient = getPrisma()): Promise<PublicHome> {
  const [today, index, recent, pills] = await Promise.all([
    listPublicShows({ ...PLAIN_SHOW_LIST, on: monthDayText(on) }, db, { cards: TODAY_LIMIT }),
    listPublicShowIndex({ band: [] }, db),
    addedShowIds(RECENT_LIMIT, db).then((ids) => getTimelineCards(ids, db)),
    listShowFlags(db),
  ]);
  return { today: { total: today.total, cards: today.cards }, recent, index, pills };
}
