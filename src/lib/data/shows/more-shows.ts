import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { showIndex, type ShowIndex } from "@/lib/data/order";
import { datePartsOf, endKey, liesWithin, startKey } from "@/lib/order/date-range";

/**
 * The shows the Complete view's More shows section links to one by one (HSA-568, HSA-570), by ID,
 * in the one show order: the other shows on the same date, with a page. A date counts only when
 * it has a year, a month and a day. The show's place and band, for the section's two count links.
 */
export interface MoreShowIds {
  sameDate: number[];
  placeId: number | null;
  bandId: number | null;
}

/** The pure walk of `moreShowIds` on a show index. Null when the show is not visible. */
export function moreShowsIn(index: ShowIndex, showId: number): MoreShowIds | null {
  const show = index.get(showId);
  if (!show) return null;
  // A full date is one day: its first and last possible day are the same.
  const day = datePartsOf(show);
  const dated = startKey(day) !== null && startKey(day) === endKey(day);
  const sameDate = dated ? index.shows.filter((other) => other.id !== showId && other.hasPage && liesWithin(datePartsOf(other), day, day)).map((other) => other.id) : [];
  return { sameDate, placeId: show.placeId, bandId: show.bandId };
}

/** The shows of `MoreShowIds`, from the show index (no query of its own once the index is read). */
export async function moreShowIds(showId: number, db: PrismaClient = getPrisma()): Promise<MoreShowIds | null> {
  return moreShowsIn(await showIndex(db), showId);
}
