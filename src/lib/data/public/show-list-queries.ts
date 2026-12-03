import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { FOLD_FROM, FOLD_TO } from "@/lib/fold-name";
import { sortByName } from "@/lib/order/names";
import type { ShowFact } from "@/lib/people/appearances";
import { nameSortSql, showIndex, withinDatesSql } from "@/lib/data/order";
import { ENTITY_FLAG, visibleSql, visibleWhere } from "@/lib/data/visibility";
import { JOIN, publicRead, SHOW_LINE } from "./selects";
import { SET_LINE } from "./show-queries";

/**
 * The queries behind the public show list (HSA-251). Each function is one query. Every select is
 * explicit and lists public fields only.
 *
 * The list holds the public shows with a page. By default only the shows that count (the rule of
 * the place and band pages, item 80): not spurious or canceled, and not of a show type that stays
 * out of the stats. `all` adds the others. Filters combine with "and".
 */
/** The filters of the list, resolved to keys and IDs. `null` means "no filter". */
export interface ShowListFilter {
  all: boolean;
  /** The first and the last date key a show's whole date must lie between (`startKey`, `endKey`). */
  fromKey: number | null;
  toKey: number | null;
  onMonth: number | null;
  onDay: number | null;
  /** Shows at these places and every place inside them. */
  placeIds: number[] | null;
  /** Shows with a counted play of one of these works. */
  workIds: number[] | null;
  /** Shows of these bands (show or set), or with these people, from `appearancesOf`. */
  who: { bandIds: number[]; showIds: number[] } | null;
  /** The chosen band chips: shows of these bands, or of any band he sat in with. */
  chips: { bandIds: number[]; satIn: boolean } | null;
}

/** The folded form of a column, as `foldName` folds text (`src/lib/fold-name.ts`). */
function folded(column: Prisma.Sql): Prisma.Sql {
  return Prisma.sql`regexp_replace(translate(lower(${column}), ${FOLD_FROM}, ${FOLD_TO}), '[^a-z0-9]', '', 'g')`;
}

/** The counted-play rule of `work-plays.ts`, for one show: complete or partial, in a counting set. */
function playedIn(workIds: number[]): Prisma.Sql {
  return Prisma.sql`EXISTS (
    SELECT 1 FROM segments seg
    JOIN sets st ON st.id = seg."setId"
    JOIN set_types stt ON stt.id = st."setTypeId" AND stt."includeInStats"
    WHERE st."showId" = sh.id AND seg."workId" = ANY(${workIds}::int[])
      AND ${visibleSql("segment", "seg.id")}
      AND seg.extent IN ('COMPLETE', 'PARTIAL')
      AND seg.delivery IS DISTINCT FROM 'RECORDING_PLAYED')`;
}

function conditions(filter: ShowListFilter): Prisma.Sql {
  const parts: Prisma.Sql[] = [];
  if (!filter.all) parts.push(Prisma.sql`sh.status NOT IN ('SPURIOUS', 'CANCELED') AND (sht.id IS NULL OR sht."includeInStats")`);
  if (filter.fromKey !== null || filter.toKey !== null) parts.push(withinDatesSql("sh", filter.fromKey, filter.toKey));
  if (filter.onMonth !== null && filter.onDay !== null) {
    parts.push(Prisma.sql`sh."dateMonth" = ${filter.onMonth}::int AND sh."dateDay" = ${filter.onDay}::int`);
  }
  if (filter.placeIds) parts.push(Prisma.sql`sh."placeId" IN (SELECT id FROM tree) AND ${visibleSql("place", 'sh."placeId"')}`);
  if (filter.workIds) parts.push(playedIn(filter.workIds));
  if (filter.who) {
    const { bandIds, showIds } = filter.who;
    parts.push(Prisma.sql`(sh."bandId" = ANY(${bandIds}::int[]) OR sh.id = ANY(${showIds}::int[])
      OR EXISTS (SELECT 1 FROM sets ws
                 WHERE ws."showId" = sh.id AND ws."bandId" = ANY(${bandIds}::int[]) AND ${visibleSql("set", "ws.id")}))`);
  }
  return parts.length === 0 ? Prisma.empty : Prisma.sql`AND ${Prisma.join(parts, " AND ")}`;
}

/** The filtered shows (every filter but the chips) and their public bands, by show and set. */
function filtered(filter: ShowListFilter): Prisma.Sql {
  return Prisma.sql`
    WITH RECURSIVE tree(id) AS (
      SELECT unnest(${filter.placeIds ?? []}::int[])
      UNION
      SELECT p.id FROM places p JOIN tree ON p."parentId" = tree.id
    ),
    base AS (
      SELECT sh.id, sh."dateYear"
      FROM shows sh
      LEFT JOIN show_types sht ON sht.id = sh."showTypeId"
      WHERE sh.slug IS NOT NULL AND ${visibleSql("show", "sh.id")} ${conditions(filter)}
    ),
    pairs AS (
      SELECT b.id AS "showId", sh."bandId" AS "bandId" FROM base b
      JOIN shows sh ON sh.id = b.id WHERE ${visibleSql("band", 'sh."bandId"')}
      UNION
      SELECT b.id, st."bandId" FROM base b
      JOIN sets st ON st."showId" = b.id
      WHERE ${visibleSql("set", "st.id")} AND ${visibleSql("band", 'st."bandId"')}
    )`;
}

export interface ShowOrderRow {
  id: number;
  dateYear: number | null;
}

/** The shows that pass every filter, chips included, in the show order (the show index sorts them). */
export async function loadShowListOrder(db: PrismaClient, filter: ShowListFilter): Promise<ShowOrderRow[]> {
  const chips = filter.chips
    ? Prisma.sql`WHERE b.id IN (
        SELECT p."showId" FROM pairs p JOIN bands bd ON bd.id = p."bandId"
        WHERE p."bandId" = ANY(${filter.chips.bandIds}::int[]) OR (${filter.chips.satIn}::boolean AND NOT bd."isHunterBand"))`
    : Prisma.empty;
  const rows = await db.$queryRaw<ShowOrderRow[]>(Prisma.sql`
    ${filtered(filter)}
    SELECT b.id, b."dateYear" FROM base b ${chips}`);
  return (await showIndex(db)).sort(rows, (row) => row.id);
}

export interface ChipCountRow {
  /** A band, or null for the count of every band he sat in with, or -1 for all filtered shows. */
  bandId: number | null;
  total: number;
}

/** The count of each band chip, under every other filter, so a chip's count is what it lists. */
export function loadChipCounts(db: PrismaClient, filter: ShowListFilter): Promise<ChipCountRow[]> {
  return db.$queryRaw<ChipCountRow[]>(Prisma.sql`
    ${filtered(filter)}
    SELECT p."bandId" AS "bandId", count(*)::int AS total FROM pairs p GROUP BY p."bandId"
    UNION ALL
    SELECT NULL, count(DISTINCT p."showId")::int FROM pairs p JOIN bands bd ON bd.id = p."bandId" WHERE NOT bd."isHunterBand"
    UNION ALL
    SELECT -1, count(*)::int FROM base`);
}

export interface NameMatchRow {
  id: number;
  name: string;
  slug: string | null;
}

/** At most this many records match one text filter. */
export const MATCH_LIMIT = 20;

/** One text filter: the records the query finds for the folded text, at most `MATCH_LIMIT`. */
function findBy(db: PrismaClient, text: string, query: (inside: string) => Prisma.Sql): Promise<NameMatchRow[]> {
  return db.$queryRaw<NameMatchRow[]>(Prisma.sql`${query(`%${text}%`)} LIMIT ${MATCH_LIMIT}`);
}

/**
 * Public works whose title or shown other names hold the folded text (item 142). Never the match
 * spellings (private) or the other names that are not shown: a match would tell which work they
 * belong to.
 */
export function findWorks(db: PrismaClient, text: string): Promise<NameMatchRow[]> {
  return findBy(db, text, (inside) => Prisma.sql`
    SELECT w.id, w.title AS name, w.slug FROM works w
    WHERE ${visibleSql("work", "w.id")}
      AND (${folded(Prisma.sql`w.title`)} LIKE ${inside}
        OR EXISTS (SELECT 1 FROM unnest(w."shownOtherNames") AS o WHERE ${folded(Prisma.sql`o`)} LIKE ${inside}))
    ORDER BY ${nameSortSql(Prisma.sql`w.title`)}, w.title, w.id`);
}

/** Public places with a public name that holds the folded text, with their latest public name. */
export function findPlaces(db: PrismaClient, text: string): Promise<NameMatchRow[]> {
  return findBy(db, text, (inside) => Prisma.sql`
    SELECT p.id, p.slug,
      (SELECT pn2.name FROM place_names pn2
       WHERE pn2."placeId" = p.id AND ${visibleSql("placeName", "pn2.id")} ORDER BY pn2.position DESC LIMIT 1) AS name
    FROM places p
    WHERE ${visibleSql("place", "p.id")}
      AND EXISTS (SELECT 1 FROM place_names pn
                  WHERE pn."placeId" = p.id AND ${visibleSql("placeName", "pn.id")} AND ${folded(Prisma.sql`pn.name`)} LIKE ${inside})
    ORDER BY p.id`);
}

/** Public bands whose name holds the folded text. */
export function findBands(db: PrismaClient, text: string): Promise<NameMatchRow[]> {
  return findBy(db, text, (inside) => Prisma.sql`
    SELECT b.id, b.name, b.slug FROM bands b
    WHERE ${visibleSql("band", "b.id")}
      AND (${folded(Prisma.sql`b.name`)} LIKE ${inside} OR ${folded(Prisma.sql`COALESCE(b."displayName", '')`)} LIKE ${inside})
    ORDER BY ${nameSortSql(Prisma.sql`b.name`)}, b.name, b.id`);
}

/** Public people whose name holds the folded text. Only the name: never a private field. */
export function findPeople(db: PrismaClient, text: string): Promise<NameMatchRow[]> {
  return findBy(db, text, (inside) => Prisma.sql`
    SELECT pp.id, pp.name, pp.slug FROM people pp
    WHERE ${visibleSql("person", "pp.id")} AND ${folded(Prisma.sql`pp.name`)} LIKE ${inside}
    ORDER BY ${nameSortSql(Prisma.sql`pp.name`)}, pp.name, pp.id`);
}

/** The shows of the list's base with their band and date: what the appearance rules need. */
export function loadListShowFacts(db: PrismaClient, all: boolean): Promise<ShowFact[]> {
  const counted = all ? Prisma.empty : Prisma.sql`AND sh.status NOT IN ('SPURIOUS', 'CANCELED') AND (sht.id IS NULL OR sht."includeInStats")`;
  return db.$queryRaw<ShowFact[]>(Prisma.sql`
    SELECT sh.id, sh."bandId", sh."dateYear", sh."dateMonth", sh."dateDay"
    FROM shows sh
    LEFT JOIN show_types sht ON sht.id = sh."showTypeId"
    WHERE sh.slug IS NOT NULL AND ${visibleSql("show", "sh.id")} ${counted}`);
}

/** Every year with a counted public show, for the sitemap's year pages. */
export async function loadShowYears(db: PrismaClient): Promise<number[]> {
  const rows = await db.$queryRaw<{ year: number }[]>(Prisma.sql`
    SELECT DISTINCT sh."dateYear" AS year
    FROM shows sh
    LEFT JOIN show_types sht ON sht.id = sh."showTypeId"
    WHERE sh.slug IS NOT NULL AND sh."dateYear" IS NOT NULL AND ${visibleSql("show", "sh.id")}
      AND sh.status NOT IN ('SPURIOUS', 'CANCELED') AND (sht.id IS NULL OR sht."includeInStats")
    ORDER BY year`);
  return rows.map((row) => row.year);
}

/** What a show card needs from a show. Public fields only; never `legacyData`. */
export function loadCardShows(db: PrismaClient, ids: number[]) {
  return db.show.findMany({
    ...publicRead("show", ids),
    select: {
      ...SHOW_LINE,
      billedAs: true,
      timeLabel: true,
      status: true,
      statusCertainty: true,
      band: { select: { name: true, slug: true, ...ENTITY_FLAG } },
    },
  });
}

/** The public sets of the shows, in order. */
export function loadCardSets(db: PrismaClient, showIds: number[]) {
  return db.set.findMany({
    ...JOIN,
    where: { showId: { in: showIds }, ...visibleWhere("set") },
    orderBy: [{ showId: "asc" }, { position: "asc" }],
    select: { id: true, showId: true, ...SET_LINE },
  });
}

/** Every public band, for the chips, in the one name sort: Hunter's own bands each get one. */
export async function loadChipBands(db: PrismaClient) {
  const bands = await db.band.findMany({ where: visibleWhere("band"), select: { id: true, slug: true, name: true, isHunterBand: true } });
  return sortByName(bands, (band) => band.name);
}

export type CardShowRow = Awaited<ReturnType<typeof loadCardShows>>[number];
export type CardSetRow = Awaited<ReturnType<typeof loadCardSets>>[number];
