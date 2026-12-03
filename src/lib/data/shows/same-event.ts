import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { showIndex, type IndexedShow } from "@/lib/data/order";
import { datePartsOf, liesWithin } from "@/lib/order/date-range";

/** The other shows of a show's event: the same event name in the same year, and in other years. */
export interface SameEvent {
  /** The event name as billed, with no year ("Furthur Festival"). */
  name: string;
  /** The other shows of this event: the same name in the same year, in the show order. */
  sameYear: IndexedShow[];
  /** The shows with the same name in other years (or with no year), in the show order. */
  otherYears: IndexedShow[];
}

/**
 * The other visible shows with the same event name (data-model item 147): one event is the shows
 * with one name in one year. From the show index, so it runs no query of its own. Null when the
 * show is not visible or has no event name. The names must match exactly: the editor suggests
 * the names already used, so one event is spelled one way.
 */
export async function sameEvent(showId: number, db: PrismaClient = getPrisma()): Promise<SameEvent | null> {
  const index = await showIndex(db);
  const show = index.get(showId);
  if (!show?.eventName) return null;
  const year = { year: show.dateYear, month: null, day: null };
  const sameYear: IndexedShow[] = [];
  const otherYears: IndexedShow[] = [];
  for (const other of index.shows) {
    if (other.id === showId || other.eventName !== show.eventName) continue;
    (liesWithin(datePartsOf(other), year, year) ? sameYear : otherYears).push(other);
  }
  return { name: show.eventName, sameYear, otherYears };
}
