import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import type { ShowFact } from "@/lib/people/appearances";
import { joinShowOrder } from "@/lib/data/order";
import { isPublicSql } from "@/lib/data/visibility";

/**
 * The counts of shows (HSA-265), each named once on the light view `show_count_facts` (migration
 * `20261202150000_counting_facts`; it reads no segment). A show is counted (`countedShow`) when it
 * is public, not canceled or spurious, of a show type that counts (item 30), and not a show Hunter
 * missed (item 127). The rules still open in HSA-29 are not applied.
 */

/**
 * `FROM ... WHERE`: the counted shows, with the `shows` row as `sh`. Add conditions with `AND`. The
 * one "counted show" of every raw query.
 */
export const COUNTED_SHOWS_SQL = Prisma.sql`
  FROM show_count_facts scf
  JOIN shows sh ON sh.id = scf.id
  WHERE scf."countedShow"`;

/** `COUNTED_SHOWS_SQL` for the shows at a public place (a show at a private place counts at no place). */
export const COUNTED_PLACE_SHOWS_SQL = Prisma.sql`${COUNTED_SHOWS_SQL} AND ${isPublicSql('sh."placeId"')}`;

/**
 * `FROM ... WHERE` with `sh`: the counted shows, or with `all` every public show, counted or not
 * (canceled, spurious, a studio session, a show Hunter missed). The show list's `all=1`.
 */
export function publicShowsSql(all: boolean): Prisma.Sql {
  return all ? Prisma.sql`FROM show_count_facts scf JOIN shows sh ON sh.id = scf.id WHERE scf.visible` : COUNTED_SHOWS_SQL;
}

/**
 * A condition on the show `sh`: it has a counted public segment of one of the works, once per show
 * (`played` in `work_show_facts`). At a counted show this is a counted play. A fragment, a tease or
 * a quote is not a play.
 */
export function playedAtShowSql(workIds: number[]): Prisma.Sql {
  return Prisma.sql`EXISTS (
    SELECT 1 FROM work_show_facts wf
    WHERE wf."showId" = sh.id AND wf."workId" = ANY(${workIds}::int[]) AND wf.played AND wf."workVisible")`;
}

/**
 * A condition: the segment (`segment_facts` as `f`) is a counted public segment at a counted show
 * (`show_count_facts` as `scf`). The one "counted performance" of every raw query on segments.
 */
export const COUNTED_SEGMENT_SQL = Prisma.sql`f."countedPublic" AND scf."countedShow"`;

/**
 * Every counted show with its band, date and order: the base of a person's appearances. With `all`,
 * every public show (the show list's `all=1`).
 */
export function countedShowFacts(db: PrismaClient, all = false): Promise<ShowFact[]> {
  return db.$queryRaw<ShowFact[]>(Prisma.sql`
    SELECT sh.id, sh."bandId", sh."dateYear", sh."dateMonth", sh."dateDay", scf.ordinal
    ${publicShowsSql(all)}`);
}

/** Every year with a counted public show that has a page: the year pages of the sitemap. */
export async function countedShowYears(db: PrismaClient): Promise<number[]> {
  const rows = await db.$queryRaw<{ year: number }[]>(Prisma.sql`
    SELECT DISTINCT sh."dateYear" AS year ${COUNTED_SHOWS_SQL}
      AND sh.slug IS NOT NULL AND sh."dateYear" IS NOT NULL
    ORDER BY year`);
  return rows.map((row) => row.year);
}

export interface PlaceCountRow {
  placeId: number;
  /** Counted shows at the place and at every place inside it. */
  total: number;
  /** Counted shows at the place itself. */
  direct: number;
}

/**
 * Shows at a place, rolled up the place tree (HSA-185): every place, at each level, in one query.
 * A show at a private place counts at no place, not even the places above it. `UNION` (not
 * `UNION ALL`) stops a loop if a place were ever made its own ancestor.
 */
export function showsAtPlaces(db: PrismaClient): Promise<PlaceCountRow[]> {
  return db.$queryRaw<PlaceCountRow[]>(Prisma.sql`
    WITH RECURSIVE counted AS (
      SELECT sh."placeId" AS pid, count(*)::int AS n
      ${COUNTED_PLACE_SHOWS_SQL}
      GROUP BY sh."placeId"
    ),
    inside(root, id) AS (
      SELECT p.id, p.id FROM places p
      UNION
      SELECT i.root, c.id FROM inside i JOIN places c ON c."parentId" = i.id
    )
    SELECT i.root AS "placeId",
      COALESCE(sum(c.n), 0)::int AS total,
      COALESCE(sum(c.n) FILTER (WHERE i.id = i.root), 0)::int AS direct
    FROM inside i LEFT JOIN counted c ON c.pid = i.id
    GROUP BY i.root`);
}

/**
 * `WITH ... pairs("showId", "bandId")`: each counted show with each public band it belongs to: the
 * band the show is billed as, and the band of each public set (a guest set). Once per pair.
 */
export const BAND_SHOW_PAIRS_SQL = Prisma.sql`
  WITH counted AS (SELECT sh.id, sh."bandId" ${COUNTED_SHOWS_SQL}),
  pairs AS (
    SELECT c.id AS "showId", c."bandId" AS "bandId" FROM counted c WHERE ${isPublicSql('c."bandId"')}
    UNION
    SELECT c.id, st."bandId" FROM counted c JOIN sets st ON st."showId" = c.id
    WHERE ${isPublicSql("st.id", "set")} AND ${isPublicSql('st."bandId"')}
  )`;

export interface BandCountRow {
  bandId: number;
  total: number;
}

/** Shows by a band, as billed and in sets: the counted shows of every public band, in one query. */
export function showsByBand(db: PrismaClient): Promise<BandCountRow[]> {
  return db.$queryRaw<BandCountRow[]>(Prisma.sql`
    ${BAND_SHOW_PAIRS_SQL}
    SELECT "bandId", count(*)::int AS total FROM pairs GROUP BY "bandId"`);
}

/** The counted shows of one band, as billed and in sets, in the show order. */
export async function bandShowIds(db: PrismaClient, bandId: number): Promise<number[]> {
  const rows = await db.$queryRaw<{ showId: number }[]>(Prisma.sql`
    ${BAND_SHOW_PAIRS_SQL}
    SELECT p."showId" FROM pairs p ${joinShowOrder('p."showId"')}
    WHERE p."bandId" = ${bandId}::int ORDER BY so.ordinal`);
  return rows.map((row) => row.showId);
}

export interface SongNumber {
  /** The song's number in the show. A continued part has the number of the song it continues. */
  number: number;
  /** A later segment of a song that already has its number (a reprise, a medley split). */
  continued: boolean;
}

/**
 * The show page's song numbering: one number per work per show, for the counted public segments,
 * in set and tree order. A segment with no number (talk, a fragment, a container, a private
 * segment) is not in the map.
 */
export async function songNumbers(db: PrismaClient, showId: number): Promise<Map<number, SongNumber>> {
  const rows = await db.segmentFact.findMany({
    where: { showId, songNumber: { not: null } },
    select: { id: true, songNumber: true, takesNumber: true },
  });
  return new Map(rows.map((row) => [row.id, { number: row.songNumber as number, continued: !row.takesNumber }]));
}

export interface SongsInShow {
  /** The counted songs: one per work, however it is split. */
  songs: number;
  /** The public fragments and aborted segments, counted apart. */
  fragments: number;
}

/** Songs in a show: the numbered songs, and the fragments apart. */
export async function songsInShow(db: PrismaClient, showId: number): Promise<SongsInShow> {
  const [songs, fragments] = await Promise.all([
    db.segmentFact.count({ where: { showId, takesNumber: true } }),
    db.segmentFact.count({ where: { showId, fragment: true, visible: true } }),
  ]);
  return { songs, fragments };
}
