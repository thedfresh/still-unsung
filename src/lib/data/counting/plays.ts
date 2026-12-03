import type { PrismaClient } from "@/generated/prisma/client";
import { markPlays } from "@/lib/counting";
import { showIndex } from "@/lib/data/order";

/**
 * The counts of works (HSA-265, data-model item 80), each named once on the view
 * `work_show_facts` (migration `20261202150000_counting_facts`): one row per work per show.
 *
 * - A **counted play** (`countedPlay`): a counted public segment of the work (song-like, complete
 *   or partial, in a set that counts) at a public show that counts. Once per show.
 * - **Heard** (`countedHeard`): a counted play, or a public fragment, tease or quote of the work.
 * - A **gap**: the shows in gaps (public, counting, with a counted play) since the previous counted
 *   play. A fragment never has a gap and never moves the next one.
 *
 * Every public count here (`timesPlayed`, `timesHeard`, `songPerformances`) reads only the rows of a
 * public work (`workVisible`), as `sangAt` does: a caller never gets a private work. The admin's raw
 * counts (`rawWorkCounts`) follow none of these rules and say so.
 */

/** Only the public works, and of those only these, or every one. */
function works(workIds?: number[]) {
  return { workVisible: true, ...(workIds === undefined ? {} : { workId: { in: workIds } }) };
}

export interface TimesPlayed {
  /** The counted plays: one per show. */
  plays: number;
  /** The debut and the last counted play. */
  firstShowId: number;
  lastShowId: number;
  /** Their places in the show index, for a sort by them (internal). */
  firstPosition: number;
  lastPosition: number;
}

/**
 * The counted shows that have a counted play, in the show order (HSA-291): the ruler a gap is
 * measured on. `places` gives the place of a show on it, from 0. One query and the show index.
 */
export async function playIndex(db: PrismaClient): Promise<{ order: number[]; places: Map<number, number> }> {
  const [index, rows] = await Promise.all([showIndex(db), db.showGapFact.findMany({ where: { inGaps: true }, select: { id: true } })]);
  const order = index.sort(rows, (row) => row.id).map((row) => row.id);
  return { order, places: new Map(order.map((id, at) => [id, at])) };
}

/** Times played: for each work with a counted play, the count and the first and last show. Two queries. */
export async function timesPlayed(db: PrismaClient, workIds?: number[]): Promise<Map<number, TimesPlayed>> {
  const [index, rows] = await Promise.all([
    showIndex(db),
    db.workShowFact.findMany({ where: { countedPlay: true, ...works(workIds) }, select: { workId: true, showId: true } }),
  ]);
  const out = new Map<number, TimesPlayed>();
  for (const row of rows) {
    const position = index.positionOf(row.showId);
    if (position === undefined) continue;
    const one = out.get(row.workId);
    if (!one) {
      out.set(row.workId, { plays: 1, firstShowId: row.showId, lastShowId: row.showId, firstPosition: position, lastPosition: position });
      continue;
    }
    one.plays += 1;
    if (position < one.firstPosition) Object.assign(one, { firstShowId: row.showId, firstPosition: position });
    if (position > one.lastPosition) Object.assign(one, { lastShowId: row.showId, lastPosition: position });
  }
  return out;
}

/** Times heard, including fragments, quotes and teases: the shows, once each, by work. */
export async function timesHeard(db: PrismaClient, workIds?: number[]): Promise<Map<number, number>> {
  const counts = await db.workShowFact.groupBy({ by: ["workId"], where: { countedHeard: true, ...works(workIds) }, _count: { _all: true } });
  return new Map(counts.map((count) => [count.workId, count._count._all]));
}

export interface SongPerformance {
  showId: number;
  /** The first counted segment in the show, or for a fragment row the first public appearance. */
  segmentId: number | null;
  /** "played" for a counted play; "fragment" for a fragment, tease or quote only. */
  kind: "played" | "fragment";
  /** The shows since the previous counted play. Null for the debut and for a fragment row. */
  gap: number | null;
  debut: boolean;
  firstHeard: boolean;
}

/**
 * The song page's list (user, 2026-12-01): every counted play of the work, one row per show in the
 * show order, with its gap. `includeFragments` adds the shows with only a fragment, tease or quote,
 * in their place, with no gap. The view says which rows count; the show index puts them in order and
 * `markPlays` finds the gap, the debut and the first heard. Three queries (the play index, the show
 * index and the rows).
 */
export async function songPerformances(db: PrismaClient, workId: number, includeFragments = false): Promise<SongPerformance[]> {
  const [index, ruler, rows] = await Promise.all([
    showIndex(db),
    playIndex(db),
    db.workShowFact.findMany({
      where: { workId, workVisible: true, countedHeard: true },
      select: { showId: true, segmentId: true, countedPlay: true, countedHeard: true },
    }),
  ]);
  return markPlays(index.sort(rows, (row) => row.showId), ruler.places)
    .filter((row) => includeFragments || row.countedPlay)
    .map((row) => ({
      showId: row.showId,
      segmentId: row.segmentId,
      kind: row.countedPlay ? "played" : "fragment",
      gap: row.gap,
      debut: row.debut,
      firstHeard: row.firstHeard,
    }));
}

export interface RawWorkCounts {
  /** Raw: every show with a segment of the work, public or not, of any status and extent. */
  rawShows: number;
  /** Raw: every segment of the work. */
  rawSegments: number;
}

/** The admin's raw counts of a work: no counting rule, no visibility rule. Never shown in public. */
export async function rawWorkCounts(db: PrismaClient, workId: number): Promise<RawWorkCounts> {
  const sums = await db.workShowFact.aggregate({
    where: { workId, rawSegments: { gt: 0 } },
    _count: { _all: true },
    _sum: { rawSegments: true },
  });
  return { rawShows: sums._count._all, rawSegments: sums._sum.rawSegments ?? 0 };
}
