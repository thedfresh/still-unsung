import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { QUOTE_RULE_KEY } from "@/lib/data/counting/where";
import { mainNameSql } from "@/lib/data/search/place-name";
import { publicNoteSql, visibleSql, visibleWithinSql, type VisibleKind } from "@/lib/data/visibility";
import type { DateRangeParts } from "@/lib/people/appearances";

/**
 * The plain SQL behind the show cards (HSA-601): flat rows, explicit columns, no nested relation
 * loads, and only the columns a card draws. Every row passes the visibility rule in its SQL form
 * (`visibleSql`, `visibleWithinSql`), built from the same table as the Prisma reads. A value of a
 * record that is not public is not read: its column comes back null. Each function is one query.
 */

const ids = (list: readonly number[]) => Prisma.sql`${[...list]}::int[]`;

/**
 * Whether one record is public, as a subquery that gives one column, `shown`, for a lateral join.
 * `OFFSET 0` keeps the test as its own step: without it, Postgres copies the test into every
 * column that reads it and runs it once per use (HSA-601: nine times a segment).
 */
const flag = (kind: VisibleKind, column: string) => Prisma.sql`(SELECT ${visibleSql(kind, column)} AS shown OFFSET 0)`;

/** The same, for a record of a parent that the query already limits to public ones (`visibleWithinSql`). */
const flagWithin = (kind: VisibleKind, inside: VisibleKind, column: string) => Prisma.sql`(SELECT ${visibleWithinSql(kind, inside, column)} AS shown OFFSET 0)`;

/** One show: its date, time, place, band, type and status, and whether it has a public recording. */
export interface CardShowSql extends DateRangeParts {
  id: number;
  slug: string | null;
  placeId: number | null;
  placeNameId: number | null;
  dateAsWritten: string | null;
  dateCertainty: string;
  placeCertainty: string;
  timeLabel: string | null;
  /** The scheduled time in seconds after midnight; 24:00 is 86,400. */
  scheduledSeconds: number | null;
  scheduledTimeCertainty: string;
  status: string;
  statusCertainty: string;
  showType: string;
  /** Null when the show has no band or its band is not public. */
  bandId: number | null;
  bandName: string | null;
  bandSlug: string | null;
  bandIsHunter: boolean | null;
  /** The name the show carries, when it is public. */
  placeNameName: string | null;
  placeShown: boolean;
  placeSlug: string | null;
  /** The main public name of the place (`mainNameSql`), when the place is public. */
  placeMainName: string | null;
  hasRecording: boolean;
  /** The show type counts (item 30). */
  typeCounts: boolean;
}

/** The public shows among `showIds`. */
export function cardShowsSql(db: PrismaClient, showIds: readonly number[]): Promise<CardShowSql[]> {
  return db.$queryRaw<CardShowSql[]>`
    SELECT s.id, s.slug, s."placeId", s."placeNameId",
      s."dateYear", s."dateMonth", s."dateDay", s."dateEndYear", s."dateEndMonth", s."dateEndDay", s."dateAsWritten",
      s."dateCertainty"::text AS "dateCertainty", s."placeCertainty"::text AS "placeCertainty", s."timeLabel",
      EXTRACT(EPOCH FROM s."scheduledTime")::int AS "scheduledSeconds", s."scheduledTimeCertainty"::text AS "scheduledTimeCertainty",
      s.status::text AS status, s."statusCertainty"::text AS "statusCertainty", st.name AS "showType", st."includeInStats" AS "typeCounts",
      CASE WHEN bv.shown THEN b.id END AS "bandId", CASE WHEN bv.shown THEN b.name END AS "bandName",
      CASE WHEN bv.shown THEN b.slug END AS "bandSlug", CASE WHEN bv.shown THEN b."isHunterBand" END AS "bandIsHunter",
      CASE WHEN nv.shown THEN pn.name END AS "placeNameName",
      pv.shown AS "placeShown", CASE WHEN pv.shown THEN p.slug END AS "placeSlug", CASE WHEN pv.shown THEN ${mainNameSql("p")} END AS "placeMainName",
      EXISTS (SELECT 1 FROM recordings r CROSS JOIN LATERAL ${flag("recording", "r.id")} rv WHERE r."showId" = s.id AND rv.shown) AS "hasRecording"
    FROM shows s
    JOIN show_types st ON st.id = s."showTypeId"
    LEFT JOIN bands b ON b.id = s."bandId"
    LEFT JOIN place_names pn ON pn.id = s."placeNameId"
    LEFT JOIN places p ON p.id = s."placeId"
    CROSS JOIN LATERAL ${flag("band", "b.id")} bv
    CROSS JOIN LATERAL ${flag("placeName", "pn.id")} nv
    CROSS JOIN LATERAL ${flag("place", "p.id")} pv
    CROSS JOIN LATERAL ${flag("show", "s.id")} sv
    WHERE s.id = ANY(${ids(showIds)}) AND sv.shown`;
}

/** The IDs of the public sets of the shows, as a subquery: a list the segments' index can start from. */
const publicSetIds = (showIds: readonly number[]) => Prisma.sql`SELECT t.id FROM sets t WHERE t."showId" = ANY(${ids(showIds)}) AND ${visibleSql("set", "t.id")}`;

/**
 * True when `column` names a public segment of a public set of the shows: the segments
 * `cardSegmentsSql` gives with `shown`. A read of what hangs on the segments (vocal entries, notes,
 * quotes, lineup entries) starts from its own rows and tests only those, so it takes the show IDs,
 * not thousands of segment IDs (HSA-630), and need not wait for the segments.
 */
const publicSegment = (column: string, showIds: readonly number[]) =>
  Prisma.sql`EXISTS (SELECT 1 FROM segments g WHERE g.id = ${Prisma.raw(column)} AND g."setId" = ANY(ARRAY(${publicSetIds(showIds)})) AND ${visibleWithinSql("segment", "set", "g.id")})`;

/**
 * The IDs of the same segments as `publicSegment`, as a list Postgres reads once. For a test beside
 * an OR: there Postgres expects to run `publicSegment` again for each row, and its estimate was 12
 * times higher than with this list.
 */
const publicSegmentIds = (showIds: readonly number[]) =>
  Prisma.sql`ARRAY(SELECT g.id FROM segments g WHERE g."setId" = ANY(ARRAY(${publicSetIds(showIds)})) AND ${visibleWithinSql("segment", "set", "g.id")})`;

/** One public set: its type, its own public band and why its setlist is incomplete. */
export interface CardSetSql {
  id: number;
  showId: number;
  typeName: string;
  typeDisplayName: string;
  /** The set type counts (item 31). */
  typeCounts: boolean;
  bandId: number | null;
  bandName: string | null;
  bandIsHunter: boolean | null;
  incompleteReason: string | null;
}

/** The public sets of the shows, in show and set order. */
export function cardSetsSql(db: PrismaClient, showIds: readonly number[]): Promise<CardSetSql[]> {
  return db.$queryRaw<CardSetSql[]>`
    SELECT t.id, t."showId", ty.name AS "typeName", ty."displayName" AS "typeDisplayName", ty."includeInStats" AS "typeCounts",
      CASE WHEN bv.shown THEN b.id END AS "bandId", CASE WHEN bv.shown THEN b.name END AS "bandName",
      CASE WHEN bv.shown THEN b."isHunterBand" END AS "bandIsHunter", ir.name AS "incompleteReason"
    FROM sets t
    JOIN set_types ty ON ty.id = t."setTypeId"
    LEFT JOIN bands b ON b.id = t."bandId"
    LEFT JOIN incomplete_reasons ir ON ir.id = t."incompleteReasonId"
    CROSS JOIN LATERAL ${flag("band", "b.id")} bv
    CROSS JOIN LATERAL ${flag("set", "t.id")} sv
    WHERE t."showId" = ANY(${ids(showIds)}) AND sv.shown
    ORDER BY t."showId", t.position`;
}

/**
 * One segment of a public set, in set order. A private segment keeps only its place, its join mark
 * and its flag, so a segue chain stays true; the rest of its columns are null (`shown` false).
 */
export interface CardSegmentSql {
  id: number;
  setId: number;
  joinsNext: string;
  shown: boolean;
  delivery: string | null;
  extent: string | null;
  portionNote: string | null;
  playedCertainty: string | null;
  cutAtStart: boolean;
  cutAtEnd: boolean;
  workCertainty: string | null;
  tuneFromCertainty: string | null;
  /** The work and the tune's work of a public segment, by ID (`cardWorksSql` reads each once); null for a private segment. */
  workId: number | null;
  tuneId: number | null;
}

/**
 * Every segment of the public sets of the shows. A segment names its work and its tune by ID
 * only: a work is in thousands of rows, so its title and facts come once each (`cardWorksSql`,
 * HSA-622). The segment's flag is tested once, as a column of a materialized step: a lateral
 * flag made Postgres run a step per row (45 ms for 9,400 segments, against 1.7 ms to read the
 * same rows bare).
 */
export function cardSegmentsSql(db: PrismaClient, showIds: readonly number[]): Promise<CardSegmentSql[]> {
  return db.$queryRaw<CardSegmentSql[]>`
    WITH g AS MATERIALIZED (
      SELECT g.id, g."setId", g."sortKey", g."joinsNext", g.delivery, g.extent, g."portionNote", g."playedCertainty", g."cutAtStart", g."cutAtEnd",
        g."workCertainty", g."tuneFromCertainty", g."workId", g."tuneFromWorkId", ${visibleWithinSql("segment", "set", "g.id")} AS shown
      FROM segments g
      WHERE g."setId" = ANY(ARRAY(${publicSetIds(showIds)}))
    )
    SELECT g.id, g."setId", g."joinsNext"::text AS "joinsNext", g.shown,
      CASE WHEN g.shown THEN g.delivery::text END AS delivery, CASE WHEN g.shown THEN g.extent::text END AS extent,
      CASE WHEN g.shown THEN g."portionNote" END AS "portionNote", CASE WHEN g.shown THEN g."playedCertainty"::text END AS "playedCertainty",
      g.shown AND g."cutAtStart" AS "cutAtStart", g.shown AND g."cutAtEnd" AS "cutAtEnd",
      CASE WHEN g.shown THEN g."workCertainty"::text END AS "workCertainty", CASE WHEN g.shown THEN g."tuneFromCertainty"::text END AS "tuneFromCertainty",
      CASE WHEN g.shown THEN g."workId" END AS "workId", CASE WHEN g.shown THEN g."tuneFromWorkId" END AS "tuneId"
    FROM g
    ORDER BY g."setId", g."sortKey"`;
}

/**
 * A work that a public segment names, as its work or its tune. Its title, its facts and its
 * default singers only when it is public.
 */
export interface CardWorkSql {
  id: number;
  shown: boolean;
  title: string | null;
  slug: string | null;
  defaultDelivery: string | null;
  /** The work's kind counts as a song by default (item 94). */
  counts: boolean | null;
  /** The work's public default singers who are public people, as person IDs, in entry order. */
  singers: number[];
}

export function cardWorksSql(db: PrismaClient, workIds: readonly number[]): Promise<CardWorkSql[]> {
  return db.$queryRaw<CardWorkSql[]>`
    SELECT w.id, w.shown, CASE WHEN w.shown THEN w.title END AS title, CASE WHEN w.shown THEN w.slug END AS slug,
      CASE WHEN w.shown THEN w."defaultDelivery"::text END AS "defaultDelivery", wk."tickedByDefault" AS counts,
      CASE WHEN w.shown THEN ARRAY(
        SELECT ws."personId" FROM work_singers ws
        WHERE ws."workId" = w.id AND ws."personId" IS NOT NULL AND ${visibleSql("workSinger", "ws.id")} AND ${visibleSql("person", 'ws."personId"')}
        ORDER BY ws.id
      ) ELSE '{}'::int[] END AS singers
    FROM (SELECT w.id, w.title, w.slug, w."defaultDelivery", w."workKindId", ${visibleSql("work", "w.id")} AS shown FROM works w WHERE w.id = ANY(${ids(workIds)}) OFFSET 0) w
    LEFT JOIN work_kinds wk ON wk.id = w."workKindId"`;
}

/** A public vocal entry of a public segment. The singer's name and page only when the singer is public; the key always, to know Hunter. */
export interface CardVocalSql {
  id: number;
  segmentId: number;
  role: string;
  personId: number | null;
  passageId: number | null;
  scopeNote: string | null;
  personKey: string | null;
  personShown: boolean;
  personName: string | null;
  personSlug: string | null;
}

/** The public vocal entries of the public segments of the shows (`publicSegment`). */
export function cardVocalsSql(db: PrismaClient, showIds: readonly number[]): Promise<CardVocalSql[]> {
  return db.$queryRaw<CardVocalSql[]>`
    SELECT ve.id, ve."segmentId", ve.role::text AS role, ve."personId", ve."passageId", ve."scopeNote",
      p.key AS "personKey", COALESCE(pv.shown, FALSE) AS "personShown", CASE WHEN pv.shown THEN p.name END AS "personName", CASE WHEN pv.shown THEN p.slug END AS "personSlug"
    FROM vocal_entries ve
    LEFT JOIN people p ON p.id = ve."personId"
    LEFT JOIN LATERAL ${flag("person", "p.id")} pv ON p.id IS NOT NULL
    CROSS JOIN LATERAL ${flagWithin("vocalEntry", "segment", "ve.id")} vv
    WHERE ${publicSegment('ve."segmentId"', showIds)} AND vv.shown
    ORDER BY ve.id`;
}

/** Where the lineup entries of the cards can sit: the bands' members, the shows, the sets and the shows' public segments (`publicSegmentIds`). */
export interface CardLineupScope {
  bandIds: readonly number[];
  showIds: readonly number[];
  setIds: readonly number[];
}

/** A public lineup entry of a public person, with the instruments it names in entry order. */
export interface CardLineupSql extends DateRangeParts {
  id: number;
  bandId: number | null;
  showId: number | null;
  setId: number | null;
  segmentId: number | null;
  personId: number;
  certainty: string;
  absent: boolean;
  memberOverride: string | null;
  personName: string;
  personSlug: string | null;
  personKey: string;
  instruments: string[];
}

export function cardLineupSql(db: PrismaClient, scope: CardLineupScope): Promise<CardLineupSql[]> {
  return db.$queryRaw<CardLineupSql[]>`
    SELECT le.id, le."bandId", le."showId", le."setId", le."segmentId", le."personId",
      le."dateYear", le."dateMonth", le."dateDay", le."dateEndYear", le."dateEndMonth", le."dateEndDay",
      le.certainty::text AS certainty, le.absent, le."memberOverride"::text AS "memberOverride",
      p.name AS "personName", p.slug AS "personSlug", p.key AS "personKey",
      ARRAY(SELECT i."displayName" FROM lineup_instruments li JOIN instruments i ON i.id = li."instrumentId" WHERE li."lineupEntryId" = le.id ORDER BY li.id) AS instruments
    FROM lineup_entries le
    JOIN people p ON p.id = le."personId"
    CROSS JOIN LATERAL ${flag("lineupEntry", "le.id")} lv
    CROSS JOIN LATERAL ${flag("person", "p.id")} pv
    WHERE (le."bandId" = ANY(${ids(scope.bandIds)}) OR le."showId" = ANY(${ids(scope.showIds)}) OR le."setId" = ANY(${ids(scope.setIds)}) OR le."segmentId" = ANY(${publicSegmentIds(scope.showIds)}))
      AND lv.shown AND pv.shown
    ORDER BY le.id`;
}

/** A public note on a public segment, in the order the notes were attached. */
export interface CardNoteSql {
  entityId: number;
  id: number;
  body: string;
}

/** The public notes of the public segments of the shows (`publicSegment`). */
export function cardNotesSql(db: PrismaClient, showIds: readonly number[]): Promise<CardNoteSql[]> {
  return db.$queryRaw<CardNoteSql[]>`
    SELECT na."entityId", n.id, n.body FROM note_attachments na JOIN notes n ON n.id = na."noteId"
    WHERE ${publicNoteSql("n")} AND ${publicSegment('na."entityId"', showIds)}
    ORDER BY na.id`;
}

/** A public "quotes" reference from a public segment to a public work (HSA-579). */
export interface CardQuoteSql {
  fromId: number;
  certainty: string;
  title: string;
  slug: string | null;
}

/** The public quotes of the public segments of the shows (`publicSegment`). */
export function cardQuotesSql(db: PrismaClient, showIds: readonly number[]): Promise<CardQuoteSql[]> {
  return db.$queryRaw<CardQuoteSql[]>`
    SELECT r."fromId", r.certainty::text AS certainty, w.title, w.slug
    FROM "references" r
    JOIN reference_kinds rk ON rk.id = r."referenceKindId"
    JOIN works w ON w.id = r."toId"
    WHERE rk."ruleKey" = ${QUOTE_RULE_KEY} AND ${publicSegment('r."fromId"', showIds)} AND ${visibleSql("reference", "r.id")} AND ${visibleSql("work", "w.id")}
    ORDER BY r.id`;
}
