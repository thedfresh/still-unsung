import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { joinShowOrder } from "@/lib/data/order";
import { ENTITY_FLAG, visibleSql, visibleWhere } from "@/lib/data/visibility";
import { DATE_PARTS, NAMED, publicRead } from "./selects";

/**
 * The counted plays of works (data-model item 80), in plain SQL so a count over the whole archive
 * is one query. One rule, shared by the song list and the song page, and the same rule as the
 * show page's numbers (`src/lib/shows/numbering.ts`):
 *
 * - a public segment of the work (the visibility rule: its set, show and parent segments are public);
 * - complete or partial: fragments and aborted segments do not count;
 * - not a recording played on air (item 107);
 * - not in a set whose type never counts, such as a soundcheck (item 31);
 * - once per show, however many segments of the work the show has.
 *
 * Still open (HSA-29): whether show status, show type (a studio session) or a partial date change a
 * count, a first, a last or a gap. The pages say the counts are provisional.
 */
const COUNTED = Prisma.sql`
  FROM segments seg
  JOIN sets st ON st.id = seg."setId"
  JOIN set_types stt ON stt.id = st."setTypeId" AND stt."includeInStats"
  JOIN shows sh ON sh.id = st."showId"
  WHERE seg."workId" IS NOT NULL
    AND ${visibleSql("segment", "seg.id")}
    AND seg.extent IN ('COMPLETE', 'PARTIAL')
    AND seg.delivery IS DISTINCT FROM 'RECORDING_PLAYED'`;

export interface PlayStatsRow {
  workId: number;
  plays: number;
  firstId: number;
  lastId: number;
  /** The places of the first and the last show in the show order, for a sort by them. */
  firstOrdinal: number;
  lastOrdinal: number;
}

/** For each work with a counted play: the number of shows, and the first and the last show in the show order. */
export function loadPlayStats(db: PrismaClient, workId?: number): Promise<PlayStatsRow[]> {
  const one = workId === undefined ? Prisma.empty : Prisma.sql`AND seg."workId" = ${workId}`;
  return db.$queryRaw<PlayStatsRow[]>(Prisma.sql`
    WITH plays AS (SELECT DISTINCT seg."workId" AS "workId", sh.id AS "showId" ${COUNTED} ${one})
    SELECT p."workId", count(*)::int AS plays,
      (array_agg(p."showId" ORDER BY so.ordinal))[1] AS "firstId",
      (array_agg(p."showId" ORDER BY so.ordinal DESC))[1] AS "lastId",
      min(so.ordinal)::int AS "firstOrdinal",
      max(so.ordinal)::int AS "lastOrdinal"
    FROM plays p ${joinShowOrder('p."showId"')} GROUP BY p."workId"`);
}

/** Every show with at least one counted play, in the show order. A gap counts the shows in this list. */
export async function loadCountedShowOrder(db: PrismaClient): Promise<number[]> {
  const rows = await db.$queryRaw<{ id: number }[]>(Prisma.sql`
    WITH played AS (SELECT DISTINCT sh.id AS id ${COUNTED})
    SELECT p.id FROM played p ${joinShowOrder("p.id")} ORDER BY so.ordinal`);
  return rows.map((row) => row.id);
}

export interface WorkPlayRow {
  showId: number;
  /** The first counted segment of the work in the show, in set and sort order. */
  segmentId: number;
}

/** The shows where the work has a counted play, one row each in the show order, with its first counted segment. */
export function loadWorkPlays(db: PrismaClient, workId: number): Promise<WorkPlayRow[]> {
  return db.$queryRaw<WorkPlayRow[]>(Prisma.sql`
    WITH plays AS (
      SELECT DISTINCT ON (sh.id) sh.id AS "showId", seg.id AS "segmentId"
      ${COUNTED} AND seg."workId" = ${workId}
      ORDER BY sh.id, st.position, seg."sortKey"
    )
    SELECT p."showId", p."segmentId" FROM plays p ${joinShowOrder('p."showId"')} ORDER BY so.ordinal`);
}

/** The date, place and address of public shows, for a line that names and links a show. */
export function loadShowLabels(db: PrismaClient, ids: number[]) {
  return db.show.findMany({
    ...publicRead("show", ids),
    select: {
      id: true,
      slug: true,
      ...DATE_PARTS,
      placeCertainty: true,
      placeName: NAMED,
    },
  });
}

/**
 * The segments of public sets of the shows: their order and their works, for the song before and
 * after. A private segment comes with its flag only, so the order stays true and no content leaks.
 */
export function loadShowSegments(db: PrismaClient, showIds: number[]) {
  return db.segment.findMany({
    where: { set: { showId: { in: showIds }, ...visibleWhere("set") } },
    orderBy: [{ setId: "asc" }, { sortKey: "asc" }],
    select: {
      id: true,
      setId: true,
      parentId: true,
      sortKey: true,
      workId: true,
      joinsNext: true,
      ...ENTITY_FLAG,
      set: { select: { showId: true, position: true } },
      work: { select: { title: true, slug: true, ...ENTITY_FLAG } },
    },
  });
}

export type ShowLabelRow = Awaited<ReturnType<typeof loadShowLabels>>[number];
export type ShowSegmentRow = Awaited<ReturnType<typeof loadShowSegments>>[number];
