import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { showIndex, type IndexedShow, type ShowIndex } from "@/lib/data/order";
import { datePartsOf, endKey, liesWithin, startKey } from "@/lib/order/date-range";

/** The previous and the next show of one kind, by ID; null at an end. */
export interface ShowSteps {
  previous: number | null;
  next: number | null;
}

/**
 * The shows the Complete view's More shows section links to (HSA-568), by ID, in the one show
 * order: the other shows on the same date, and the previous and next show at the same place and
 * by the same band. Only shows with a page. A date counts only when it has a year, a month and a day.
 */
export interface MoreShowIds {
  sameDate: number[];
  place: ShowSteps;
  band: ShowSteps;
}

const NONE: ShowSteps = { previous: null, next: null };

/** The steps among the shows with a page that `same` accepts; none when `key` is null. */
function stepsOf(index: ShowIndex, id: number, key: number | null, same: (show: IndexedShow) => number | null): ShowSteps {
  if (key === null) return NONE;
  const accept = (show: IndexedShow) => show.hasPage && same(show) === key;
  return { previous: index.previous(id, accept)?.id ?? null, next: index.next(id, accept)?.id ?? null };
}

/** The pure walk of `moreShowIds` on a show index. Null when the show is not visible. */
export function moreShowsIn(index: ShowIndex, showId: number): MoreShowIds | null {
  const show = index.get(showId);
  if (!show) return null;
  // A full date is one day: its first and last possible day are the same.
  const day = datePartsOf(show);
  const dated = startKey(day) !== null && startKey(day) === endKey(day);
  const sameDate = dated ? index.shows.filter((other) => other.id !== showId && other.hasPage && liesWithin(datePartsOf(other), day, day)).map((other) => other.id) : [];
  return {
    sameDate,
    place: stepsOf(index, showId, show.placeId, (other) => other.placeId),
    band: stepsOf(index, showId, show.bandId, (other) => other.bandId),
  };
}

/** The shows of `MoreShowIds`, from the show index (no query of its own once the index is read). */
export async function moreShowIds(showId: number, db: PrismaClient = getPrisma()): Promise<MoreShowIds | null> {
  return moreShowsIn(await showIndex(db), showId);
}
