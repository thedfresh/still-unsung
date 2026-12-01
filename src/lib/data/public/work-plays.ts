import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { ENTITY_FLAG } from "./visibility";

/**
 * The counted plays of works (data-model item 80), in plain SQL so a count over the whole archive
 * is one query. One rule, shared by the song list and the song page, and the same rule as the
 * show page's numbers (`src/lib/shows/numbering.ts`):
 *
 * - a public segment of the work, in a public set of a public show, whose parent (if any) is public;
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
  JOIN entities se ON se.id = seg.id AND se."isPublic"
  LEFT JOIN entities pe ON pe.id = seg."parentId"
  JOIN sets st ON st.id = seg."setId"
  JOIN entities ste ON ste.id = st.id AND ste."isPublic"
  JOIN set_types stt ON stt.id = st."setTypeId" AND stt."includeInStats"
  JOIN shows sh ON sh.id = st."showId"
  JOIN entities she ON she.id = sh.id AND she."isPublic"
  WHERE seg."workId" IS NOT NULL
    AND seg.extent IN ('COMPLETE', 'PARTIAL')
    AND seg.delivery IS DISTINCT FROM 'RECORDING_PLAYED'
    AND (seg."parentId" IS NULL OR pe."isPublic")`;

/** The date order of shows (as for the previous and next show): a missing part sorts first. */
const ORDER_KEYS = Prisma.sql`
  COALESCE(sh."dateYear", 0) AS y, COALESCE(sh."dateMonth", 0) AS m, COALESCE(sh."dateDay", 0) AS d,
  COALESCE(sh."orderOnDate", 0) AS o`;

export interface PlayStatsRow {
  workId: number;
  plays: number;
  firstId: number;
  lastId: number;
}

/** For each work with a counted play: the number of shows, and the first and the last show. */
export function loadPlayStats(db: PrismaClient, workId?: number): Promise<PlayStatsRow[]> {
  const one = workId === undefined ? Prisma.empty : Prisma.sql`AND seg."workId" = ${workId}`;
  return db.$queryRaw<PlayStatsRow[]>(Prisma.sql`
    WITH plays AS (SELECT DISTINCT seg."workId" AS "workId", sh.id AS "showId", ${ORDER_KEYS} ${COUNTED} ${one})
    SELECT "workId", count(*)::int AS plays,
      (array_agg("showId" ORDER BY y, m, d, o, "showId"))[1] AS "firstId",
      (array_agg("showId" ORDER BY y DESC, m DESC, d DESC, o DESC, "showId" DESC))[1] AS "lastId"
    FROM plays GROUP BY "workId"`);
}

/** Every show with at least one counted play, in date order. A gap counts the shows in this list. */
export async function loadCountedShowOrder(db: PrismaClient): Promise<number[]> {
  const rows = await db.$queryRaw<{ id: number }[]>(Prisma.sql`
    SELECT DISTINCT sh.id AS id, ${ORDER_KEYS} ${COUNTED} ORDER BY y, m, d, o, id`);
  return rows.map((row) => row.id);
}

export interface WorkPlayRow {
  showId: number;
  /** The first counted segment of the work in the show, in set and sort order. */
  segmentId: number;
}

/** The shows where the work has a counted play, one row each, with its first counted segment. */
export function loadWorkPlays(db: PrismaClient, workId: number): Promise<WorkPlayRow[]> {
  return db.$queryRaw<WorkPlayRow[]>(Prisma.sql`
    SELECT DISTINCT ON (sh.id) sh.id AS "showId", seg.id AS "segmentId"
    ${COUNTED} AND seg."workId" = ${workId}
    ORDER BY sh.id, st.position, seg."sortKey"`);
}

const NAMED = { select: { name: true, ...ENTITY_FLAG } } as const;

/** The date, place and address of public shows, for a line that names and links a show. */
export function loadShowLabels(db: PrismaClient, ids: number[]) {
  return db.show.findMany({
    where: { id: { in: ids }, entity: { isPublic: true } },
    select: {
      id: true,
      slug: true,
      dateYear: true,
      dateMonth: true,
      dateDay: true,
      dateEndYear: true,
      dateEndMonth: true,
      dateEndDay: true,
      dateAsWritten: true,
      dateCertainty: true,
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
    where: { set: { showId: { in: showIds }, entity: { isPublic: true } } },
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
