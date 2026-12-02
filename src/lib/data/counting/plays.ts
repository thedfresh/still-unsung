import type { PrismaClient } from "@/generated/prisma/client";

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
 * Every public count here (`timesPlayed`, `songPerformances`) reads only the rows of a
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
  /** Their places in the show order, for a sort by them (internal). */
  firstOrdinal: number;
  lastOrdinal: number;
}

/** Times played: for each work with a counted play, the count and the first and last show. Two queries. */
export async function timesPlayed(db: PrismaClient, workIds?: number[]): Promise<Map<number, TimesPlayed>> {
  const [counts, ends] = await Promise.all([
    db.workShowFact.groupBy({ by: ["workId"], where: { countedPlay: true, ...works(workIds) }, _count: { _all: true } }),
    db.workShowFact.findMany({
      where: { countedPlay: true, OR: [{ debut: true }, { lastPlay: true }], ...works(workIds) },
      select: { workId: true, showId: true, ordinal: true, debut: true, lastPlay: true },
    }),
  ]);
  const first = new Map(ends.filter((row) => row.debut).map((row) => [row.workId, row]));
  const last = new Map(ends.filter((row) => row.lastPlay).map((row) => [row.workId, row]));
  const out = new Map<number, TimesPlayed>();
  for (const count of counts) {
    const a = first.get(count.workId);
    const b = last.get(count.workId);
    if (!a || !b) continue;
    out.set(count.workId, { plays: count._count._all, firstShowId: a.showId, lastShowId: b.showId, firstOrdinal: a.ordinal, lastOrdinal: b.ordinal });
  }
  return out;
}

export interface SongPerformance {
  showId: number;
  /** The first counted segment in the show, or for a fragment row the first public appearance. */
  segmentId: number | null;
  /**
   * "played" for a counted play. Else heard only: a "fragment" (a fragment or tease of the work
   * itself) or a "quote" (the work is quoted inside a segment of another work).
   */
  kind: "played" | "fragment" | "quote";
  /** The shows since the previous counted play. Null for the debut and for a fragment row. */
  gap: number | null;
  debut: boolean;
  firstHeard: boolean;
}

/**
 * The song page's list (user, 2026-12-01): every counted play of the work, one row per show in the
 * show order, with its gap. `includeFragments` adds the shows with only a fragment, tease or quote,
 * in their place, with no gap. One query, or two with fragments.
 */
export async function songPerformances(db: PrismaClient, workId: number, includeFragments = false): Promise<SongPerformance[]> {
  const rows = await db.workShowFact.findMany({
    where: { workId, workVisible: true, ...(includeFragments ? { countedHeard: true } : { countedPlay: true }) },
    orderBy: { ordinal: "asc" },
    select: { showId: true, segmentId: true, countedPlay: true, gap: true, debut: true, firstHeard: true },
  });
  // A heard row that is not a play is a quote when its segment is of another work.
  const heardOnly = rows.flatMap((row) => (row.countedPlay || row.segmentId === null ? [] : [row.segmentId]));
  const segments = heardOnly.length === 0 ? [] : await db.segmentFact.findMany({ where: { id: { in: heardOnly } }, select: { id: true, workId: true } });
  const ownWork = new Map(segments.map((row) => [row.id, row.workId === workId]));
  return rows.map((row) => ({
    showId: row.showId,
    segmentId: row.segmentId,
    kind: row.countedPlay ? "played" : row.segmentId !== null && ownWork.get(row.segmentId) === false ? "quote" : "fragment",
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
