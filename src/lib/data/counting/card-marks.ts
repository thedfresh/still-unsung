import type { PrismaClient } from "@/generated/prisma/client";
import { playedOrHeardMark } from "./heard";
import type { CountingMark } from "./shows";
import { allOf } from "@/lib/data/visibility";
import { HEARD_EXTENTS, PLAYED_EXTENTS, performedAtListedShowWhere } from "./where";

/** Whether a segment's set type and its show's type count: what a card mark reads besides the extent. */
export interface MarkPlace {
  setCounts: boolean;
  showCounts: boolean;
}

/**
 * The mark of one segment that `cardMarkedIds` passed (item 189): at a show whose type counts, its
 * counting mark (`playedOrHeardMark`); at a show whose type does not count, how it would read if
 * the show counted. A card lists those songs, marked as not counted; nothing counts them.
 */
export function cardMarkOf(extent: string, place: MarkPlace): CountingMark {
  if (place.showCounts) return playedOrHeardMark({ extent, set: { setType: { includeInStats: place.setCounts } } });
  return (PLAYED_EXTENTS as readonly string[]).includes(extent) ? "played" : extent === "ABORTED" ? "aborted" : "fragment";
}

/**
 * The segments of these shows that a show card marks: a counted play or a heard segment, or a
 * performed song at a show whose type does not count (`performedAtListedShowWhere`, the two rules
 * in one, with no OR). The shows' filter sits in the set level, so the database starts from their sets.
 */
function cardMarkWhere(showIds: number[]) {
  return performedAtListedShowWhere({ showId: { in: showIds } });
}

/**
 * The IDs of the segments of these shows that a card marks and that are only heard (HSA-601,
 * HSA-630): those `cardMarkWhere` passes whose extent is a fragment or an aborted song. Only these
 * change a card's line: `cardMarkOf` words them "fragment", "aborted" or "soundcheck", and a card
 * reads "fragment" and "aborted" alone (`setLine`). A played segment's mark changes nothing on a
 * card, so a card does not read the thousands of them (8,900 rows on the generated archive). The
 * caller has each segment's extent, its set's type and its show's type, and words each with
 * `cardMarkOf`. One query, with no nested read; only the ID.
 */
export async function cardHeardIds(db: PrismaClient, showIds: number[]): Promise<number[]> {
  const rows = await db.segment.findMany({ where: allOf(cardMarkWhere(showIds), { extent: { in: [...HEARD_EXTENTS] } }), select: { id: true } });
  return rows.map((row) => row.id);
}

/**
 * The marks of a show card's setlist (item 189), by `cardMarkOf`. `notCounted`: the shows whose
 * type does not count and that have a song, whose cards say so and carry no song count. One query.
 */
export async function cardMarks(db: PrismaClient, showIds: number[]): Promise<{ marks: Map<number, CountingMark>; notCounted: Set<number> }> {
  const rows = await db.segment.findMany({
    where: cardMarkWhere(showIds),
    select: { id: true, extent: true, set: { select: { showId: true, setType: { select: { includeInStats: true } }, show: { select: { showType: { select: { includeInStats: true } } } } } } },
  });
  const notCounted = new Set<number>();
  const marks = new Map<number, CountingMark>();
  for (const row of rows) {
    const showCounts = row.set.show.showType.includeInStats;
    marks.set(row.id, cardMarkOf(row.extent, { setCounts: row.set.setType.includeInStats, showCounts }));
    if (!showCounts) notCounted.add(row.set.showId);
  }
  return { marks, notCounted };
}
